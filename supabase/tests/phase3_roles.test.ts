// @vitest-environment node
//
// Phase 3 (roles and matching) migration and demo roles, run in PGlite with
// the Supabase stand-in. Starts from the demo designers + demo roles.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { roles as seedRoles } from "../../src/data/seed.js";
import { addUser, apiCaller, createDb, type Envelope } from "./helpers.ts";

type Role = {
  id: string;
  title: string;
  company: string;
  employmentType: string;
  remote: boolean;
  salary: string;
  fields: string[];
  live: boolean;
  status: string;
};
type MyRole = Role & { screened: number; shortlisted: number };
type Job = Role & {
  applied: boolean;
  saved: boolean;
  match: { score: number; tier: string; explanation: string } | null;
};
type Candidate = {
  score: number;
  tier: string;
  explanation: string;
  shortlisted: boolean;
  designer: {
    id: string;
    name: string;
    fields: string[];
    openToWork: boolean;
    styleBreakdown: { field: string; pct: number }[];
    projects: { id: string; coverStyle: string | null; coverPath: string | null }[];
  };
};
type Dashboard = {
  role: Role;
  stats: { openRoles: number; strongMatches: number; shortlisted: number; autoScreened: number };
  funnel: { sourced: number; cleared: number; shortlisted: number };
  candidates: Candidate[];
};

let db: PGlite;
let call: <T = Record<string, unknown>>(fn: string, ...args: unknown[]) => Promise<Envelope<T>>;

// Demo accounts (supabase/seed/*.sql)
const DEMO_NAT = "d0000000-0000-4000-8000-000000000001";
const DEMO_PACKAGING_ROLE = "f0000000-0000-4000-8000-000000000001";
const DEMO_DESIGNERS = 6;

// Real accounts made in the tests
const DESIGNER = "30000000-0000-0000-0000-000000000001"; // designer, no work yet
const RECRUITER = "30000000-0000-0000-0000-000000000002"; // owns Siam Snacks
const OTHER = "30000000-0000-0000-0000-000000000003"; // owns another company
const NOBODY = "30000000-0000-0000-0000-000000000004"; // no designer profile, no company

const roleInput = (overrides: Record<string, unknown> = {}) => ({
  title: "Packaging lead",
  employmentType: "full_time",
  location: "Bangkok",
  remote: false,
  salaryMin: 50000,
  salaryMax: 70000,
  fields: ["Packaging", "Branding"],
  brief: "Snack packaging that sells itself.",
  ...overrides,
});

const jobs = (user: string, input: Record<string, unknown> = {}) =>
  call<Job[]>("dispatch", "jobs", user, input);

beforeAll(async () => {
  db = await createDb({ seed: true, roles: true });
  call = apiCaller(db);
  for (const [id, email, name] of [
    [DESIGNER, "designer@example.com", "Somchai Jaidee"],
    [RECRUITER, "recruiter@example.com", "Rattana Hiring"],
    [OTHER, "other@example.com", "Other Recruiter"],
    [NOBODY, "nobody@example.com", "No Body"],
  ]) {
    await addUser(db, id, email, name);
  }
  await call("create_designer_profile", DESIGNER, {
    headline: "Packaging designer",
    primaryField: "packaging",
  });
  await call("create_company", RECRUITER, { name: "Siam Snacks" });
  await call("create_company", OTHER, { name: "Other Co" });
});

describe("demo roles and match scores", () => {
  it("loads every demo role, live, under its own demo company", async () => {
    const res = await db.query<{ title: string; company: string; status: string }>(
      `select r.title, c.name as company, r.status from public.roles r
         join public.companies c on c.id = r.company_id order by r.published_at desc`,
    );
    expect(res.rows.map((r) => r.title)).toEqual(seedRoles.map((r) => r.title));
    expect(res.rows.map((r) => r.company)).toEqual(seedRoles.map((r) => r.company));
    expect(res.rows.every((r) => r.status === "live")).toBe(true);
  });

  it("scores every demo designer against every live role with the v1 formula", async () => {
    const counts = await db.query<{ n: number }>(
      "select count(*)::int as n from public.match_scores",
    );
    expect(counts.rows[0].n).toBe(seedRoles.length * DEMO_DESIGNERS);

    // score = min(99, Σ pct of the role's fields); tier follows the score
    const wrong = await db.query<{ n: number }>(`
      select count(*)::int as n
        from public.match_scores m
       where m.score <> least(99, coalesce((
               select sum(b.pct) from public.designer_field_breakdown b
                 join public.role_fields rf on rf.field_code = b.field_code and rf.role_id = m.role_id
                where b.designer_id = m.designer_id), 0))
          or m.tier <> case when m.score >= 85 then 'strong' when m.score >= 70 then 'good'
                            when m.score >= 40 then 'possible' else 'stretch' end`);
    expect(wrong.rows[0].n).toBe(0);
  });

  it("gives Natwadee 50 + 17 + 16 = 83 for the packaging brief", async () => {
    // Her 3 projects carry Packaging ×3, Branding, Typography, Illustration →
    // 50 / 17 / 17 / 16 (largest remainder: Branding and Illustration round up).
    const res = await db.query<{ score: number; tier: string }>(
      "select score, tier from public.match_scores where role_id = $1 and designer_id = $2",
      [DEMO_PACKAGING_ROLE, DEMO_NAT],
    );
    expect(res.rows[0]).toEqual({ score: 83, tier: "good" });
  });

  it("can be loaded again without duplicating anything", async () => {
    await db.exec(readFileSync(join(__dirname, "..", "seed", "demo_roles.sql"), "utf8"));
    const res = await db.query<{ roles: number; scores: number }>(
      "select (select count(*)::int from public.roles) as roles, (select count(*)::int from public.match_scores) as scores",
    );
    expect(res.rows[0]).toEqual({
      roles: seedRoles.length,
      scores: seedRoles.length * DEMO_DESIGNERS,
    });
  });
});

describe("jobs (designer side)", () => {
  it("lists every live role, newest first, with no match before any work is published", async () => {
    const res = await jobs(DESIGNER);
    expect(res.status).toBe(200);
    expect(res.body.data!.map((j) => j.title)).toEqual(seedRoles.map((r) => r.title));
    expect(res.body.data!.every((j) => j.match === null && !j.applied && !j.saved)).toBe(true);
    expect(res.body.data![0]).toMatchObject({
      company: "Siam Kitchen Co.",
      employmentType: "Full-time",
      salary: "฿45,000 – 65,000 / month",
      fields: ["Branding", "Packaging", "Typography"],
      live: true,
    });
  });

  it("filters by type and remote, and limits", async () => {
    const titles = async (input: Record<string, unknown>) =>
      (await jobs(DESIGNER, input)).body.data!.map((j) => j.title);
    expect(await titles({ filter: "full_time" })).toEqual([
      "Packaging designer",
      "Brand designer",
      "Product designer",
    ]);
    expect(await titles({ filter: "freelance" })).toEqual(["Motion designer"]);
    expect(await titles({ filter: "remote" })).toEqual([
      "Illustrator (contract)",
      "Product designer",
      "Motion designer",
    ]);
    expect(await titles({ limit: "2" })).toHaveLength(2);
    expect((await jobs(DESIGNER, { filter: "part_time" })).body.error?.code).toBe("invalid_filter");
    expect((await jobs(DESIGNER, { limit: "lots" })).body.error?.code).toBe("invalid_limit");
  });

  it("formats day and project rates", async () => {
    const salaries = Object.fromEntries(
      (await jobs(DESIGNER)).body.data!.map((j) => [j.title, j.salary]),
    );
    expect(salaries["Illustrator (contract)"]).toBe("฿2,500 / day");
    expect(salaries["Motion designer"]).toBe("฿35,000 / project");
  });

  it("ranks a designer's jobs by match and explains each one", async () => {
    const list = (await jobs(DEMO_NAT)).body.data!;
    const scores = list.map((j) => j.match!.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(list[0]).toMatchObject({
      title: "Packaging designer",
      match: {
        score: 83,
        tier: "good",
        explanation:
          "Your Packaging and Branding work fits this brief — 3 of 3 brief fields covered.",
      },
    });
    const product = list.find((j) => j.title === "Product designer")!;
    expect(product.match).toMatchObject({
      score: 0,
      tier: "stretch",
      explanation: "A stretch — none of your work is tagged UI/UX or Motion yet.",
    });
  });

  it("scores new work as soon as it's published, and drops it on delete", async () => {
    const created = await call<{ id: string }>("create_project", DESIGNER, {
      title: "Durian chips",
      fields: ["Packaging", "Typography"],
    });
    const projectId = created.body.data!.id;
    await call("add_project_media", DESIGNER, {
      projectId,
      path: `${DESIGNER}/${projectId}/cover.jpg`,
    });
    await call("publish_project", DESIGNER, { projectId });

    const packaging = (await jobs(DESIGNER)).body.data!.find(
      (j) => j.title === "Packaging designer",
    )!;
    // Packaging 50 + Typography 50 = 100, capped at 99
    expect(packaging.match).toMatchObject({
      score: 99,
      tier: "strong",
      explanation:
        "Your Packaging and Typography work fits this brief — 2 of 3 brief fields covered.",
    });

    await call("delete_project", DESIGNER, { projectId });
    expect((await jobs(DESIGNER)).body.data!.every((j) => j.match === null)).toBe(true);
  });
});

describe("create_role", () => {
  const create = (user: string, overrides: Record<string, unknown> = {}) =>
    call<MyRole>("dispatch", "create_role", user, roleInput(overrides));

  it("needs a company", async () => {
    expect((await create(NOBODY)).body.error?.code).toBe("no_company");
    expect((await create(DESIGNER)).body.error?.code).toBe("no_company");
  });

  it("validates input", async () => {
    const code = async (overrides: Record<string, unknown>) =>
      (await create(RECRUITER, overrides)).body.error?.code;
    expect(await code({ title: " " })).toBe("invalid_title");
    expect(await code({ employmentType: "internship" })).toBe("invalid_type");
    expect(await code({ location: "" })).toBe("invalid_location");
    expect(await code({ remote: "maybe" })).toBe("invalid_remote");
    expect(await code({ salaryMin: "lots" })).toBe("invalid_salary");
    expect(await code({ salaryMin: 80000, salaryMax: 50000 })).toBe("invalid_salary");
    expect(await code({ salaryMin: 20000000 })).toBe("invalid_salary");
    expect(await code({ salaryUnit: "week" })).toBe("invalid_salary_unit");
    expect(await code({ fields: [] })).toBe("invalid_fields");
    expect(await code({ fields: ["Knitting"] })).toBe("invalid_fields");
    expect(
      await code({
        fields: ["Branding", "Packaging", "UI/UX", "Illustration", "Motion", "Editorial"],
      }),
    ).toBe("invalid_fields");
    expect(await code({ brief: "x".repeat(2001) })).toBe("too_long");
  });

  it("posts a live role, scored against every designer at once", async () => {
    const res = await create(RECRUITER, { employmentType: "Full-time", remote: true });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      title: "Packaging lead",
      company: "Siam Snacks",
      employmentType: "Full-time",
      remote: true,
      salary: "฿50,000 – 70,000 / month",
      fields: ["Branding", "Packaging"],
      live: true,
      status: "live",
      shortlisted: 0,
    });

    const roleId = res.body.data!.id;
    const scored = await db.query<{ n: number; cleared: number }>(
      "select count(*)::int as n, (count(*) filter (where score >= 70))::int as cleared from public.match_scores where role_id = $1",
      [roleId],
    );
    expect(scored.rows[0].n).toBe(DEMO_DESIGNERS);
    expect(res.body.data!.screened).toBe(scored.rows[0].cleared);

    // ...and designers see it in Find Jobs straight away
    expect((await jobs(DEMO_NAT)).body.data!.some((j) => j.id === roleId)).toBe(true);
  });

  it("asks which company when you belong to several, and only accepts your own", async () => {
    const second = await call<{ companies: { id: string; name: string }[] }>(
      "create_company",
      RECRUITER,
      {
        name: "Siam Drinks",
      },
    );
    const drinks = second.body.data!.companies.find((c) => c.name === "Siam Drinks")!;
    const other = await db.query<{ id: string }>(
      "select id from public.companies where name = 'Other Co'",
    );

    expect((await create(RECRUITER)).body.error?.code).toBe("choose_company");
    expect((await create(RECRUITER, { companyId: other.rows[0].id })).body.error?.code).toBe(
      "not_member",
    );
    expect((await create(RECRUITER, { companyId: "not-a-uuid" })).body.error?.code).toBe(
      "not_member",
    );

    const res = await create(RECRUITER, {
      companyId: drinks.id,
      title: "Label designer",
      salaryMin: 2000,
      salaryMax: null,
      salaryUnit: "day",
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ company: "Siam Drinks", salary: "฿2,000 / day" });
  });
});

describe("my_roles, dashboard and talent (recruiter side)", () => {
  let roleId: string;

  beforeAll(async () => {
    const mine = await call<MyRole[]>("dispatch", "my_roles", RECRUITER, {});
    roleId = mine.body.data!.find((r) => r.title === "Packaging lead")!.id;
  });

  it("lists only your own companies' roles", async () => {
    const mine = (await call<MyRole[]>("dispatch", "my_roles", RECRUITER, {})).body.data!;
    expect(mine.map((r) => r.title).sort()).toEqual(["Label designer", "Packaging lead"]);
    expect((await call<MyRole[]>("dispatch", "my_roles", OTHER, {})).body.data).toEqual([]);
    expect((await call<MyRole[]>("dispatch", "my_roles", NOBODY, {})).body.data).toEqual([]);
  });

  it("builds the dashboard for your role", async () => {
    const res = await call<Dashboard>("dispatch", "dashboard", RECRUITER, { roleId });
    expect(res.status).toBe(200);
    const { stats, funnel, candidates, role } = res.body.data!;
    expect(role.title).toBe("Packaging lead");
    expect(stats.openRoles).toBe(2);
    expect(stats.autoScreened).toBe(DEMO_DESIGNERS);
    expect(funnel.sourced).toBe(DEMO_DESIGNERS);
    expect(stats.strongMatches).toBe(candidates.filter((c) => c.score >= 85).length);
    expect(funnel.cleared).toBe(candidates.filter((c) => c.score >= 70).length);

    const scores = candidates.map((c) => c.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    const top = candidates[0];
    expect(top.explanation).toMatch(/^(Their|A stretch — none of their)/);
    expect(top.shortlisted).toBe(false);
    expect(top.designer.styleBreakdown.reduce((sum, s) => sum + s.pct, 0)).toBe(100);
    expect(top.designer.projects.length).toBeGreaterThan(0);
    expect(top.designer.projects[0].coverStyle).toMatch(/gradient/);
  });

  it("hides other companies' roles", async () => {
    expect(
      (await call("dispatch", "dashboard", RECRUITER, { roleId: DEMO_PACKAGING_ROLE })).status,
    ).toBe(404);
    expect((await call("dispatch", "dashboard", OTHER, { roleId })).status).toBe(404);
    expect((await call("dispatch", "dashboard", RECRUITER, {})).status).toBe(404);
    expect((await call("dispatch", "dashboard", RECRUITER, { roleId: "nope" })).status).toBe(404);
    expect((await call("dispatch", "talent", OTHER, { roleId })).status).toBe(404);
  });

  it("searches talent by field, open to work, minimum score and text", async () => {
    const talent = async (input: Record<string, unknown>) =>
      (await call<Candidate[]>("dispatch", "talent", RECRUITER, { roleId, ...input })).body.data!;

    const all = await talent({});
    expect(all).toHaveLength(DEMO_DESIGNERS);

    const motion = await talent({ field: "Motion" });
    expect(motion.length).toBeGreaterThan(0);
    expect(motion.every((c) => c.designer.fields.includes("Motion"))).toBe(true);
    expect(await talent({ field: "motion" })).toHaveLength(motion.length); // codes work too

    expect((await talent({ openOnly: "true" })).every((c) => c.designer.openToWork)).toBe(true);
    expect((await talent({ minScore: "50" })).every((c) => c.score >= 50)).toBe(true);
    expect((await talent({ q: "natwadee" })).map((c) => c.designer.id)).toEqual([DEMO_NAT]);
    expect(await talent({ q: "chiang mai" })).toEqual([]); // location isn't searched

    const bad = (input: Record<string, unknown>) =>
      call("dispatch", "talent", RECRUITER, { roleId, ...input });
    expect((await bad({ field: "Knitting" })).body.error?.code).toBe("invalid_field");
    expect((await bad({ minScore: "high" })).body.error?.code).toBe("invalid_min_score");
  });

  it("closing a role stops matching and hides it from Find Jobs", async () => {
    expect((await call("dispatch", "close_role", OTHER, { roleId })).status).toBe(404);

    const closed = await call<MyRole>("dispatch", "close_role", RECRUITER, { roleId });
    expect(closed.body.data).toMatchObject({ live: false, status: "closed", screened: 0 });
    expect((await jobs(DEMO_NAT)).body.data!.some((j) => j.id === roleId)).toBe(false);

    const dash = await call<Dashboard>("dispatch", "dashboard", RECRUITER, { roleId });
    expect(dash.body.data).toMatchObject({
      candidates: [],
      stats: { openRoles: 1, autoScreened: 0 },
    });

    const mine = (await call<MyRole[]>("dispatch", "my_roles", RECRUITER, {})).body.data!;
    expect(mine.map((r) => r.live)).toEqual([true, false]); // live roles first
  });
});

describe("access", () => {
  it("needs sign-in for every Phase 3 endpoint", async () => {
    for (const endpoint of [
      "jobs",
      "my_roles",
      "create_role",
      "close_role",
      "dashboard",
      "talent",
    ]) {
      expect((await call("dispatch", endpoint, null, {})).status).toBe(401);
    }
  });

  it("lets n8n_api use dispatch but not the new tables or functions", async () => {
    await db.exec("set role n8n_api");
    try {
      expect((await call("dispatch", "jobs", DESIGNER, {})).status).toBe(200);
      await expect(call("jobs", DESIGNER, {})).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.roles")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.match_scores")).rejects.toThrow(
        /permission denied/,
      );
      await expect(db.query("select matching.recompute_for_role(null)")).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await db.exec("reset role");
    }
  });

  it("removes the demo companies and roles with the documented cleanup", async () => {
    await db.exec(`
      delete from public.companies where created_by in (select id from public.profiles where is_demo);
      delete from auth.users where id in (select id from public.profiles where is_demo);`);
    const left = await db.query<{ roles: number; companies: number; demo: number }>(`
      select (select count(*)::int from public.roles) as roles,
             (select count(*)::int from public.companies) as companies,
             (select count(*)::int from public.profiles where is_demo) as demo`);
    // Only the real recruiters' roles and companies are left.
    expect(left.rows[0]).toEqual({ roles: 2, companies: 3, demo: 0 });
  });
});
