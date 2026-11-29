// @vitest-environment node
//
// Phase 4 (pipeline) migration: applications with a status timeline, saved
// roles and private shortlists. PGlite with the Supabase stand-in, starting
// from the demo designers + demo roles.

import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, apiCaller, asUser, createDb, type Envelope } from "./helpers.ts";

type AppEvent = { from: string | null; to: string; at: string };
type Application = { id: string; status: string; coverNote: string | null; events: AppEvent[] };
type Job = {
  id: string;
  title: string;
  live: boolean;
  applied: boolean;
  saved: boolean;
  application: Application | null;
};
type Applicant = Application & {
  roleId: string;
  score: number;
  explanation: string;
  shortlisted: boolean;
  applied: boolean;
  designer: { id: string; name: string };
};
type MyRole = {
  id: string;
  title: string;
  screened: number;
  shortlisted: number;
  applicants: number;
};
type ShortlistEntry = {
  designer: { id: string };
  role: { id: string };
  score: number;
  note: string | null;
  suggested: boolean;
};

let db: PGlite;
let call: <T = Record<string, unknown>>(fn: string, ...args: unknown[]) => Promise<Envelope<T>>;

const DEMO_NAT = "d0000000-0000-4000-8000-000000000001";
const DESIGNER = "40000000-0000-0000-0000-000000000001";
const DESIGNER_2 = "40000000-0000-0000-0000-000000000002";
const RECRUITER = "40000000-0000-0000-0000-000000000003";
const OTHER = "40000000-0000-0000-0000-000000000004";
const NOBODY = "40000000-0000-0000-0000-000000000005";

let roleId: string; // RECRUITER's live role
let closedRoleId: string; // RECRUITER's closed role

const d = <T = Record<string, unknown>>(
  endpoint: string,
  user: string | null,
  input: Record<string, unknown> = {},
) => call<T>("dispatch", endpoint, user, input);
const jobOf = async (user: string, id: string) =>
  (await d<Job[]>("jobs", user)).body.data!.find((j) => j.id === id);
const applicationsOf = async (user: string) =>
  (await d<{ applied: Job[]; saved: Job[] }>("my_applications", user)).body.data!;
const applicantsOf = async (user: string, role = roleId) =>
  d<Applicant[]>("applicants", user, { roleId: role });

beforeAll(async () => {
  db = await createDb({ seed: true, roles: true });
  call = apiCaller(db);
  for (const [id, email, name] of [
    [DESIGNER, "designer@example.com", "Somchai Jaidee"],
    [DESIGNER_2, "designer2@example.com", "Malee Dee"],
    [RECRUITER, "recruiter@example.com", "Rattana Hiring"],
    [OTHER, "other@example.com", "Other Recruiter"],
    [NOBODY, "nobody@example.com", "No Body"],
  ]) {
    await addUser(db, id, email, name);
  }
  await d("create_designer_profile", DESIGNER, {
    headline: "Packaging designer",
    primaryField: "packaging",
  });
  await d("create_designer_profile", DESIGNER_2, {
    headline: "Brand designer",
    primaryField: "branding",
  });
  await d("create_company", RECRUITER, { name: "Siam Snacks" });
  await d("create_company", OTHER, { name: "Other Co" });

  const role = {
    employmentType: "full_time",
    location: "Bangkok",
    fields: ["Packaging", "Branding"],
  };
  roleId = (await d<MyRole>("create_role", RECRUITER, { ...role, title: "Packaging lead" })).body
    .data!.id;
  closedRoleId = (await d<MyRole>("create_role", RECRUITER, { ...role, title: "Old role" })).body
    .data!.id;
  await d("close_role", RECRUITER, { roleId: closedRoleId });
});

describe("applying (designer)", () => {
  it("starts with nothing applied or saved", async () => {
    const job = await jobOf(DESIGNER, roleId);
    expect(job).toMatchObject({ applied: false, saved: false, application: null });
    expect(await applicationsOf(DESIGNER)).toEqual({ applied: [], saved: [] });
  });

  it("validates", async () => {
    expect((await d("apply_to_role", NOBODY, { roleId })).body.error?.code).toBe(
      "no_designer_profile",
    );
    expect((await d("apply_to_role", DESIGNER, { roleId: closedRoleId })).status).toBe(404);
    expect((await d("apply_to_role", DESIGNER, { roleId: "nope" })).status).toBe(404);
    expect(
      (await d("apply_to_role", DESIGNER, { roleId, note: "x".repeat(501) })).body.error?.code,
    ).toBe("too_long");
  });

  it("applies with a note and starts the timeline", async () => {
    const res = await d<Job>("apply_to_role", DESIGNER, {
      roleId,
      note: "I love snack packaging.",
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      id: roleId,
      applied: true,
      application: {
        status: "applied",
        coverNote: "I love snack packaging.",
        events: [{ from: null, to: "applied" }],
      },
    });
    expect((await d("apply_to_role", DESIGNER, { roleId })).body.error?.code).toBe(
      "already_applied",
    );
    expect((await jobOf(DESIGNER, roleId))?.applied).toBe(true);
    expect((await applicationsOf(DESIGNER)).applied.map((j) => j.id)).toEqual([roleId]);
  });
});

describe("saving roles (designer)", () => {
  it("saves and unsaves, idempotently", async () => {
    expect((await d("save_role", NOBODY, { roleId })).body.error?.code).toBe("no_designer_profile");
    expect((await d("save_role", DESIGNER, { roleId: closedRoleId })).status).toBe(404);

    expect((await d<Job>("save_role", DESIGNER, { roleId })).body.data?.saved).toBe(true);
    expect((await d<Job>("save_role", DESIGNER, { roleId })).status).toBe(200);
    expect((await jobOf(DESIGNER, roleId))?.saved).toBe(true);
    expect((await applicationsOf(DESIGNER)).saved.map((j) => j.id)).toEqual([roleId]);

    expect((await d<Job>("unsave_role", DESIGNER, { roleId })).body.data?.saved).toBe(false);
    expect((await d<Job>("unsave_role", DESIGNER, { roleId })).status).toBe(200);
    expect((await applicationsOf(DESIGNER)).saved).toEqual([]);
  });
});

describe("applicants and statuses (recruiter)", () => {
  it("lists applicants only for your own roles", async () => {
    const res = await applicantsOf(RECRUITER);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data![0]).toMatchObject({
      roleId,
      status: "applied",
      coverNote: "I love snack packaging.",
      applied: true,
      shortlisted: false,
      designer: { id: DESIGNER, name: "Somchai Jaidee" },
    });
    expect(res.body.data![0].explanation).toMatch(/their/);
    expect((await applicantsOf(OTHER)).status).toBe(404);
  });

  it("moves an application along and records every step", async () => {
    const appId = (await applicantsOf(RECRUITER)).body.data![0].id;
    const setStatus = (user: string, status: string, id = appId) =>
      d<Applicant>("set_application_status", user, { applicationId: id, status });

    expect((await setStatus(RECRUITER, "applied")).body.error?.code).toBe("invalid_status");
    expect((await setStatus(RECRUITER, "withdrawn")).body.error?.code).toBe("invalid_status");
    expect((await setStatus(OTHER, "viewed")).status).toBe(404);
    expect((await setStatus(RECRUITER, "viewed", "not-a-uuid")).status).toBe(404);

    await setStatus(RECRUITER, "viewed");
    await setStatus(RECRUITER, "viewed"); // no-op: no extra event
    const res = await setStatus(RECRUITER, "interview");
    expect(res.body.data!.status).toBe("interview");

    // The designer sees the status and the whole timeline.
    const mine = (await applicationsOf(DESIGNER)).applied[0].application!;
    expect(mine.status).toBe("interview");
    expect(mine.events.map((e) => e.to)).toEqual(["applied", "viewed", "interview"]);
    expect(mine.events.map((e) => e.from)).toEqual([null, "applied", "viewed"]);
  });

  it("counts applicants on My Roles and the dashboard", async () => {
    await d("apply_to_role", DESIGNER_2, { roleId });
    const mine = (await d<MyRole[]>("my_roles", RECRUITER)).body.data!.find(
      (r) => r.id === roleId,
    )!;
    expect(mine.applicants).toBe(2);
    const dash = await d<{ stats: { applicants: number } }>("dashboard", RECRUITER, { roleId });
    expect(dash.body.data!.stats.applicants).toBe(2);
  });
});

describe("withdrawing (designer)", () => {
  it("withdraws, blocks status changes, and can apply again", async () => {
    const res = await d<Job>("withdraw_application", DESIGNER_2, { roleId });
    expect(res.body.data).toMatchObject({ applied: false, application: { status: "withdrawn" } });

    const list = (await applicantsOf(RECRUITER)).body.data!;
    expect(list.map((a) => a.status)).toEqual(["interview", "withdrawn"]); // withdrawn last
    const withdrawnId = list[1].id;
    const blocked = await d("set_application_status", RECRUITER, {
      applicationId: withdrawnId,
      status: "viewed",
    });
    expect(blocked.body.error?.code).toBe("withdrawn");
    expect((await d("dashboard", RECRUITER, { roleId })).body.data).toMatchObject({
      stats: { applicants: 1 },
    });

    const again = await d<Job>("apply_to_role", DESIGNER_2, { roleId, note: "Second try" });
    expect(again.status).toBe(200);
    expect(again.body.data!.application).toMatchObject({
      status: "applied",
      coverNote: "Second try",
    });
    expect(again.body.data!.application!.events.map((e) => e.to)).toEqual([
      "applied",
      "withdrawn",
      "applied",
    ]);
  });

  it("can't withdraw once decided, or without an application", async () => {
    const id = (await applicantsOf(RECRUITER)).body.data!.find(
      (a) => a.designer.id === DESIGNER_2,
    )!.id;
    await d("set_application_status", RECRUITER, { applicationId: id, status: "rejected" });
    expect((await d("withdraw_application", DESIGNER_2, { roleId })).body.error?.code).toBe(
      "cannot_withdraw",
    );
    expect((await d("withdraw_application", NOBODY, { roleId })).status).toBe(404);
  });

  it("keeps applications to roles that have since closed", async () => {
    const tmp = (
      await d<MyRole>("create_role", RECRUITER, {
        title: "Short-lived",
        employmentType: "contract",
        location: "Bangkok",
        fields: ["Branding"],
      })
    ).body.data!.id;
    await d("apply_to_role", DESIGNER, { roleId: tmp });
    await d("close_role", RECRUITER, { roleId: tmp });
    const applied = (await applicationsOf(DESIGNER)).applied;
    expect(applied.find((j) => j.id === tmp)).toMatchObject({ live: false, applied: true });
    expect((await applicantsOf(RECRUITER, tmp)).body.data).toHaveLength(1);
  });
});

describe("shortlists (recruiter, private)", () => {
  it("adds idempotently and shows up in the counts and candidate lists", async () => {
    expect((await d("add_shortlist", OTHER, { roleId, designerId: DEMO_NAT })).status).toBe(404);
    expect(
      (await d("add_shortlist", RECRUITER, { roleId, designerId: NOBODY })).body.error?.code,
    ).toBe("designer_not_found");
    expect(
      (await d("add_shortlist", RECRUITER, { roleId, designerId: "nope" })).body.error?.code,
    ).toBe("designer_not_found");

    expect(
      (
        await d("add_shortlist", RECRUITER, {
          roleId,
          designerId: DEMO_NAT,
          note: "Great packaging",
        })
      ).status,
    ).toBe(200);
    expect((await d("add_shortlist", RECRUITER, { roleId, designerId: DEMO_NAT })).status).toBe(
      200,
    ); // keeps the note

    const dash = await d<{
      stats: { shortlisted: number };
      funnel: { shortlisted: number };
      candidates: { designer: { id: string }; shortlisted: boolean }[];
    }>("dashboard", RECRUITER, { roleId });
    expect(dash.body.data!.stats.shortlisted).toBe(1);
    expect(dash.body.data!.funnel.shortlisted).toBe(1);
    expect(dash.body.data!.candidates.find((c) => c.designer.id === DEMO_NAT)?.shortlisted).toBe(
      true,
    );
    expect(
      (await d<MyRole[]>("my_roles", RECRUITER)).body.data!.find((r) => r.id === roleId)
        ?.shortlisted,
    ).toBe(1);

    const list = (await d<ShortlistEntry[]>("shortlists", RECRUITER)).body.data!;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      designer: { id: DEMO_NAT },
      role: { id: roleId },
      note: "Great packaging",
      suggested: false,
    });
    expect(list[0].score).toBeGreaterThan(0);
    expect((await d<ShortlistEntry[]>("shortlists", RECRUITER, { roleId })).body.data).toHaveLength(
      1,
    );
    expect((await d<ShortlistEntry[]>("shortlists", OTHER)).body.data).toEqual([]);
    expect((await d("shortlists", OTHER, { roleId })).status).toBe(404);
  });

  it("never shows a shortlist to the designer (D5)", async () => {
    await d("add_shortlist", RECRUITER, { roleId, designerId: DESIGNER });
    // Nothing in the designer's own API responses mentions it...
    expect(JSON.stringify(await applicationsOf(DESIGNER))).not.toMatch(/shortlist/i);
    expect(JSON.stringify((await d("jobs", DESIGNER)).body)).not.toMatch(/shortlist/i);
    // ...and row-level security hides the table from them.
    // Supabase grants table access to `authenticated` by default; RLS decides the rows.
    await db.exec(
      "grant select on public.shortlists, public.roles, public.company_members to authenticated",
    );
    const asDesigner = await asUser(db, DESIGNER, () =>
      db.query("select * from public.shortlists"),
    );
    const asRecruiter = await asUser(db, RECRUITER, () =>
      db.query("select * from public.shortlists"),
    );
    expect(asDesigner.rows).toEqual([]);
    expect(asRecruiter.rows).toHaveLength(2);
  });

  it("removes, idempotently", async () => {
    await d("remove_shortlist", RECRUITER, { roleId, designerId: DESIGNER });
    expect((await d("remove_shortlist", RECRUITER, { roleId, designerId: DEMO_NAT })).status).toBe(
      200,
    );
    expect((await d("remove_shortlist", RECRUITER, { roleId, designerId: DEMO_NAT })).status).toBe(
      200,
    );
    expect((await d<ShortlistEntry[]>("shortlists", RECRUITER)).body.data).toEqual([]);
    expect((await d("remove_shortlist", OTHER, { roleId, designerId: DEMO_NAT })).status).toBe(404);
  });
});

describe("access", () => {
  it("needs sign-in for every Phase 4 endpoint", async () => {
    for (const endpoint of [
      "my_applications",
      "apply_to_role",
      "withdraw_application",
      "save_role",
      "unsave_role",
      "applicants",
      "set_application_status",
      "shortlists",
      "add_shortlist",
      "remove_shortlist",
    ]) {
      expect((await d(endpoint, null)).status).toBe(401);
    }
  });

  it("lets n8n_api use dispatch but not the new tables or functions", async () => {
    await db.exec("set role n8n_api");
    try {
      expect((await d("my_applications", DESIGNER)).status).toBe(200);
      await expect(call("my_applications", DESIGNER, {})).rejects.toThrow(/permission denied/);
      for (const table of ["applications", "application_events", "saved_roles", "shortlists"]) {
        await expect(db.query(`select * from public.${table}`)).rejects.toThrow(
          /permission denied/,
        );
      }
    } finally {
      await db.exec("reset role");
    }
  });
});
