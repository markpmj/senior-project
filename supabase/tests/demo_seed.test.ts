// @vitest-environment node
//
// supabase/seed/demo_accounts.sql: loads, is re-runnable, feeds Discover, and
// is removed by the one-line cleanup without touching real accounts.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { designers, projects } from "../../src/data/seed.js";
import { addUser, apiCaller, createDb, type Envelope } from "./helpers.ts";

type Feed = { items: { title: string; coverStyle: string | null; designer: { name: string } }[] };

let db: PGlite;
let call: <T>(fn: string, ...args: unknown[]) => Promise<Envelope<T>>;
const seedSql = readFileSync(join(__dirname, "..", "seed", "demo_accounts.sql"), "utf8");
const REAL = "20000000-0000-0000-0000-000000000001";

beforeAll(async () => {
  db = await createDb({ seed: true });
  call = apiCaller(db);
});

describe("demo accounts seed", () => {
  it("creates every demo designer, flagged as demo", async () => {
    const res = await db.query<{ n: number }>("select count(*)::int as n from public.profiles where is_demo");
    expect(res.rows[0].n).toBe(designers.length);
  });

  it("fills Discover with every demo project, in seed order", async () => {
    const feed = await call<Feed>("dispatch", "feed", null, { limit: 60 });
    const items = feed.body.data!.items;
    expect(items.map((p) => p.title)).toEqual(projects.map((p) => p.title));
    expect(items[0]).toMatchObject({ designer: { name: "ณัฐวดี ศรีสุข" } });
    expect(items.every((p) => p.coverStyle?.startsWith("linear-gradient"))).toBe(true);
  });

  it("gives every demo designer a breakdown that adds up to 100", async () => {
    const res = await db.query<{ total: number }>(
      "select sum(pct)::int as total from public.designer_field_breakdown group by designer_id",
    );
    expect(res.rows).toHaveLength(designers.length);
    expect(res.rows.every((r) => r.total === 100)).toBe(true);
  });

  it("can be loaded again without duplicating anything", async () => {
    await db.exec(seedSql);
    const res = await db.query<{ n: number }>("select count(*)::int as n from public.projects");
    expect(res.rows[0].n).toBe(projects.length);
  });

  it("is removed by the one-line cleanup, leaving real accounts alone", async () => {
    await addUser(db, REAL, "real@example.com", "Real Person");
    await db.exec(
      "delete from auth.users where id in (select id from public.profiles where is_demo);",
    );
    const left = await db.query<{ profiles: number; projects: number }>(
      "select (select count(*)::int from public.profiles) as profiles, (select count(*)::int from public.projects) as projects",
    );
    expect(left.rows[0]).toEqual({ profiles: 1, projects: 0 });
  });
});
