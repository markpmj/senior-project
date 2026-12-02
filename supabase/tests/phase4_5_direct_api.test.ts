// @vitest-environment node
//
// Phase 4.5: kanso_api, the browser's only entry point. Runs the calls the way
// Supabase does — as the `anon` or `authenticated` role, with the caller's id
// in the JWT claims (auth.uid()).

import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, apiCaller, asUser, createDb, type Envelope } from "./helpers.ts";

let db: PGlite;

const ALICE = "50000000-0000-0000-0000-000000000001";
const BOB = "50000000-0000-0000-0000-000000000002";

/** Call kanso_api as the current role (set by asUser / asAnon). */
async function kanso<T = Record<string, unknown>>(endpoint: string, input: unknown = {}) {
  const res = await db.query<{ r: Envelope<T> }>("select public.kanso_api($1, $2) as r", [
    endpoint,
    input,
  ]);
  return res.rows[0].r;
}

async function asAnon<T>(fn: () => Promise<T>): Promise<T> {
  await db.exec("set role anon; select set_config('request.jwt.claim.sub', '', false);");
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
}

beforeAll(async () => {
  db = await createDb({ seed: true });
  await addUser(db, ALICE, "alice@example.com", "Alice Designer");
  await addUser(db, BOB, "bob@example.com", "Bob Recruiter");
});

describe("kanso_api signed out (anon)", () => {
  it("serves the public feed", async () => {
    const res = await asAnon(() => kanso<{ items: unknown[] }>("feed", { limit: 3 }));
    expect(res.status).toBe(200);
    expect(res.body.data!.items).toHaveLength(3);
  });

  it("refuses everything else with the usual 401 envelope", async () => {
    for (const endpoint of [
      "get_me",
      "my_projects",
      "jobs",
      "create_role",
      "apply_to_role",
      "applicants",
    ]) {
      const res = await asAnon(() => kanso(endpoint));
      expect(res).toEqual({
        status: 401,
        body: { error: { code: "unauthorized", message: "Sign in to continue." } },
      });
    }
  });
});

describe("kanso_api signed in (authenticated)", () => {
  it("acts as the user in the JWT", async () => {
    const me = await asUser(db, ALICE, () =>
      kanso<{ profile: { id: string; email: string } }>("get_me"),
    );
    expect(me.status).toBe(200);
    expect(me.body.data!.profile).toMatchObject({ id: ALICE, email: "alice@example.com" });
  });

  it("ignores any user id in the input", async () => {
    const me = await asUser(db, ALICE, () =>
      kanso<{ profile: { id: string } }>("get_me", { userId: BOB, p_user_id: BOB }),
    );
    expect(me.body.data!.profile.id).toBe(ALICE);
  });

  it("writes through the same functions and rules as before", async () => {
    const created = await asUser(db, ALICE, () =>
      kanso<{ designer: { headline: string } }>("create_designer_profile", {
        headline: "Packaging designer",
        primaryField: "packaging",
      }),
    );
    expect(created.status).toBe(200);
    expect(created.body.data!.designer.headline).toBe("Packaging designer");

    const again = await asUser(db, ALICE, () =>
      kanso("create_designer_profile", { headline: "Again", primaryField: "branding" }),
    );
    expect(again.status).toBe(409);

    await asUser(db, BOB, () => kanso("create_company", { name: "Bob Studio" }));
    const role = await asUser(db, BOB, () =>
      kanso<{ id: string }>("create_role", {
        title: "Packaging lead",
        employmentType: "full_time",
        location: "Bangkok",
        fields: ["Packaging"],
      }),
    );
    expect(role.status).toBe(201);

    const applied = await asUser(db, ALICE, () =>
      kanso<{ applied: boolean }>("apply_to_role", { roleId: role.body.data!.id, note: "Hi" }),
    );
    expect(applied.status).toBe(201);
    expect(applied.body.data!.applied).toBe(true);

    // Alice can't see Bob's applicants; Bob can.
    expect(
      (await asUser(db, ALICE, () => kanso("applicants", { roleId: role.body.data!.id }))).status,
    ).toBe(404);
    const list = await asUser(db, BOB, () =>
      kanso<unknown[]>("applicants", { roleId: role.body.data!.id }),
    );
    expect(list.body.data).toHaveLength(1);
  });

  it("returns the 404 envelope for unknown endpoints", async () => {
    expect((await asUser(db, ALICE, () => kanso("drop_everything"))).status).toBe(404);
  });
});

describe("one door", () => {
  it("doesn't let the browser roles call the api or matching schemas directly", async () => {
    const call = apiCaller(db);
    for (const run of [asAnon, (fn: () => Promise<unknown>) => asUser(db, ALICE, fn)]) {
      await expect(run(() => call("dispatch", "get_me", ALICE, {}))).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        run(() => db.query("select matching.recompute_for_designer($1)", [ALICE])),
      ).rejects.toThrow(/permission denied/);
    }
  });

  it("doesn't expose the Phase 1 helper functions", async () => {
    for (const sql of ["select public.make_initials('A B')", "select public.handle_new_user()"]) {
      await expect(asAnon(() => db.query(sql))).rejects.toThrow(/permission denied/);
      await expect(asUser(db, ALICE, () => db.query(sql))).rejects.toThrow(/permission denied/);
    }
  });

  it("still fires the updated_at trigger for a user who can't execute it directly", async () => {
    // Supabase lets a user update their own profile row under RLS; the trigger
    // must keep working after the revoke (EXECUTE is checked when a trigger is
    // created, not when it fires).
    await db.exec("grant select, update on public.profiles to authenticated");
    const before = await db.query<{ updated_at: string }>(
      "select updated_at from public.profiles where id = $1",
      [ALICE],
    );
    await asUser(db, ALICE, () =>
      db.query("update public.profiles set location = 'Chiang Mai' where id = $1", [ALICE]),
    );
    const after = await db.query<{ location: string; updated_at: string }>(
      "select location, updated_at from public.profiles where id = $1",
      [ALICE],
    );
    expect(after.rows[0].location).toBe("Chiang Mai");
    expect(new Date(after.rows[0].updated_at).getTime()).toBeGreaterThanOrEqual(
      new Date(before.rows[0].updated_at).getTime(),
    );
  });

  it("keeps n8n's role working for the legacy workflows", async () => {
    await db.exec("set role n8n_api");
    try {
      const res = await db.query<{ r: Envelope }>("select api.dispatch('get_me', $1, '{}') as r", [
        ALICE,
      ]);
      expect(res.rows[0].r.status).toBe(200);
      await expect(db.query("select public.kanso_api('get_me', '{}')")).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await db.exec("reset role");
    }
  });
});
