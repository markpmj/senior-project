// @vitest-environment node
//
// Runs the real migration in PGlite (Postgres compiled to WASM) — no Docker
// needed — with a minimal stand-in for Supabase's `auth` schema.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const migrationsDir = join(__dirname, "..", "migrations");

const AUTH_STUB = `
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'
  );
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
`;

type Envelope = {
  status: number;
  body: { data?: Record<string, unknown>; error?: { code: string; message: string } };
};

let db: PGlite;

async function call(fn: string, ...args: unknown[]): Promise<Envelope> {
  const params = args.map((_, i) => `$${i + 1}`).join(", ");
  const res = await db.query<{ r: Envelope }>(`select api.${fn}(${params}) as r`, args);
  return res.rows[0].r;
}

async function addUser(id: string, email: string, displayName?: string) {
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [
    id,
    email,
    displayName ? { display_name: displayName } : {},
  ]);
}

const DESIGNER = "00000000-0000-0000-0000-000000000001";
const RECRUITER = "00000000-0000-0000-0000-000000000002";
const NOBODY = "00000000-0000-0000-0000-0000000000ff";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH_STUB);
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  await addUser(DESIGNER, "nat@example.com", "ณัฐวดี ศรีสุข");
  await addUser(RECRUITER, "hr@siamkitchen.example");
});

describe("phase 1 accounts migration", () => {
  it("seeds the ten creative fields", async () => {
    const res = await db.query<{ n: number }>("select count(*)::int as n from public.fields");
    expect(res.rows[0].n).toBe(10);
  });

  it("creates a profile with initials for every new auth user", async () => {
    const res = await db.query<{ display_name: string; initials: string }>(
      "select display_name, initials from public.profiles where id = $1",
      [DESIGNER],
    );
    expect(res.rows[0]).toEqual({ display_name: "ณัฐวดี ศรีสุข", initials: "ณศ" });

    const hr = await db.query<{ display_name: string }>(
      "select display_name from public.profiles where id = $1",
      [RECRUITER],
    );
    expect(hr.rows[0].display_name).toBe("hr"); // falls back to the email name
  });

  it("get_me returns the account, and 404 for unknown users", async () => {
    const me = await call("get_me", DESIGNER);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({
      profile: { email: "nat@example.com", activeView: "designer", initials: "ณศ" },
      designer: null,
      companies: [],
    });

    const missing = await call("get_me", NOBODY);
    expect(missing).toEqual({
      status: 404,
      body: { error: { code: "not_found", message: "Account not found." } },
    });
  });

  it("validates designer onboarding input", async () => {
    expect((await call("create_designer_profile", DESIGNER, {})).body.error?.code).toBe(
      "invalid_headline",
    );
    expect(
      (await call("create_designer_profile", DESIGNER, { headline: "Hi", primaryField: "nope" }))
        .body.error?.code,
    ).toBe("invalid_field");
    expect(
      (
        await call("create_designer_profile", DESIGNER, {
          headline: "Hi",
          primaryField: "packaging",
          ratePerDay: "lots",
        })
      ).body.error?.code,
    ).toBe("invalid_rate");
  });

  it("creates a designer profile once", async () => {
    const created = await call("create_designer_profile", DESIGNER, {
      headline: "Packaging designer",
      primaryField: "packaging",
      ratePerDay: 3200,
      location: "Bangkok",
    });
    expect(created.status).toBe(200);
    expect(created.body.data).toMatchObject({
      profile: { location: "Bangkok", activeView: "designer" },
      designer: { headline: "Packaging designer", primaryField: "packaging", ratePerDay: 3200 },
    });

    const again = await call("create_designer_profile", DESIGNER, {
      headline: "Again",
      primaryField: "branding",
    });
    expect(again.status).toBe(409);
  });

  it("creates a company with the caller as owner", async () => {
    expect(
      (await call("create_company", RECRUITER, { name: "Siam Kitchen", website: "ftp://x" })).status,
    ).toBe(400);

    const created = await call("create_company", RECRUITER, {
      name: "Siam Kitchen Co.",
      location: "Bangkok",
      website: "https://siamkitchen.example",
    });
    expect(created.status).toBe(200);
    expect(created.body.data).toMatchObject({
      profile: { activeView: "recruiter" },
      companies: [{ name: "Siam Kitchen Co.", initials: "SK", memberRole: "owner" }],
    });
  });

  it("only switches to a view the user can use", async () => {
    const noCompany = await call("update_me", DESIGNER, { activeView: "recruiter" });
    expect(noCompany.status).toBe(403);
    expect(noCompany.body.error?.code).toBe("no_company");

    const noDesigner = await call("update_me", RECRUITER, { activeView: "designer" });
    expect(noDesigner.body.error?.code).toBe("no_designer_profile");

    const ok = await call("update_me", DESIGNER, {
      locale: "th",
      languages: ["Thai", " English ", ""],
      displayNameEn: "Natwadee Srisuk",
    });
    expect(ok.body.data).toMatchObject({
      profile: { locale: "th", languages: ["Thai", "English"], displayNameEn: "Natwadee Srisuk" },
    });

    expect((await call("update_me", DESIGNER, { locale: "fr" })).status).toBe(400);
  });

  it("reports caller context for role checks", async () => {
    const ctx = await call("get_caller_context", RECRUITER);
    expect(ctx.body.data).toMatchObject({ hasDesignerProfile: false });
    expect((ctx.body.data?.companyIds as string[]).length).toBe(1);
  });

  it("dispatch routes allowlisted endpoints and rejects everything else", async () => {
    expect((await call("dispatch", "get_me", DESIGNER, {})).status).toBe(200);
    expect((await call("dispatch", "update_me", DESIGNER, { locale: "en" })).status).toBe(200);
    expect((await call("dispatch", "drop_everything", DESIGNER, {})).body.error?.code).toBe(
      "unknown_endpoint",
    );
    expect((await call("dispatch", "get_me", null, {})).status).toBe(401);
    expect((await call("dispatch", "update_me", DESIGNER, [1, 2])).body.error?.code).toBe(
      "invalid_body",
    );
  });

  it("lets the n8n role run dispatch only — no direct functions or tables", async () => {
    await db.exec("set role n8n_api");
    try {
      const me = await call("dispatch", "get_me", DESIGNER, {});
      expect(me.status).toBe(200);
      await expect(call("get_me", DESIGNER)).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.profiles")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });
});
