// @vitest-environment node
//
// Phase 2 (portfolio) migration, run in PGlite with the Supabase stand-in.

import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, apiCaller, asUser, createDb, type Envelope } from "./helpers.ts";

type Project = {
  id: string;
  status: string;
  fields: string[];
  coverPath: string | null;
  media: { path: string }[];
  publishedAt: string | null;
};
type Feed = { items: (Project & { designer: { name: string; fields: string[] } })[]; nextCursor: unknown };

let db: PGlite;
let call: <T = Record<string, unknown>>(fn: string, ...args: unknown[]) => Promise<Envelope<T>>;

const NAT = "10000000-0000-0000-0000-000000000001";
const PAVINA = "10000000-0000-0000-0000-000000000002";
const HR = "10000000-0000-0000-0000-000000000003"; // no designer profile

const path = (user: string, project: string, name = "cover") => `${user}/${project}/${name}.jpg`;

async function createProject(user: string, input: Record<string, unknown>) {
  return call<Project>("create_project", user, input);
}

/** Create → add one image → publish; returns the project id. */
async function publishedProject(user: string, fields: string[], title = "Project") {
  const created = await createProject(user, { title, fields });
  const id = created.body.data!.id;
  await call("add_project_media", user, { projectId: id, path: path(user, id) });
  const published = await call<Project>("publish_project", user, { projectId: id });
  expect(published.status).toBe(200);
  return id;
}

beforeAll(async () => {
  db = await createDb();
  call = apiCaller(db);
  await addUser(db, NAT, "nat@example.com", "Natwadee Srisuk");
  await addUser(db, PAVINA, "pavina@example.com", "Pavina Tangman");
  await addUser(db, HR, "hr@example.com");
  await call("create_designer_profile", NAT, { headline: "Packaging designer", primaryField: "packaging" });
  await call("create_designer_profile", PAVINA, { headline: "Brand designer", primaryField: "branding" });
});

describe("create_project", () => {
  it("validates input", async () => {
    expect((await createProject(NAT, { fields: ["Branding"] })).body.error?.code).toBe("invalid_title");
    expect((await createProject(NAT, { title: "X" })).body.error?.code).toBe("invalid_fields");
    expect((await createProject(NAT, { title: "X", fields: [] })).body.error?.code).toBe("invalid_fields");
    expect((await createProject(NAT, { title: "X", fields: ["Knitting"] })).body.error?.message).toMatch(
      /Knitting/,
    );
    expect(
      (await createProject(NAT, { title: "X", fields: ["branding", "packaging", "ui-ux", "motion", "3d", "social"] }))
        .body.error?.code,
    ).toBe("invalid_fields");
    expect((await createProject(NAT, { title: "X", fields: ["Branding"], linkUrl: "ftp://x" })).status).toBe(400);
    expect((await createProject(HR, { title: "X", fields: ["Branding"] })).status).toBe(403);
  });

  it("creates a draft with labels or codes, de-duplicating fields and tools", async () => {
    const res = await createProject(NAT, {
      title: "Mango Chili — packaging system",
      description: "Warm, spice-forward identity.",
      role: "Art direction",
      tools: ["Illustrator", " Illustrator ", "Figma", ""],
      linkUrl: "https://example.com/mango",
      fields: ["Packaging", "branding", "packaging"],
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: "draft",
      fields: ["Branding", "Packaging"], // display order of the taxonomy
      coverPath: null,
      media: [],
      publishedAt: null,
    });
    expect((res.body.data as unknown as { tools: string[] }).tools.sort()).toEqual(["Figma", "Illustrator"]);
  });
});

describe("images and publishing", () => {
  it("only accepts images inside the caller's own project folder", async () => {
    const { body } = await createProject(NAT, { title: "Paths", fields: ["Packaging"] });
    const id = body.data!.id;

    const wrongUser = await call("add_project_media", NAT, { projectId: id, path: path(PAVINA, id) });
    expect(wrongUser.body.error?.code).toBe("invalid_path");
    const badType = await call("add_project_media", NAT, { projectId: id, path: `${NAT}/${id}/x.gif` });
    expect(badType.body.error?.code).toBe("invalid_path");
    const traversal = await call("add_project_media", NAT, { projectId: id, path: `${NAT}/${id}/../x.jpg` });
    expect(traversal.body.error?.code).toBe("invalid_path");
    const notMine = await call("add_project_media", PAVINA, { projectId: id, path: path(PAVINA, id) });
    expect(notMine.status).toBe(404);
    const badId = await call("add_project_media", NAT, { projectId: "not-a-uuid", path: "x" });
    expect(badId.status).toBe(404);
  });

  it("uses the first image as cover until another is marked as cover", async () => {
    const { body } = await createProject(NAT, { title: "Covers", fields: ["Packaging"] });
    const id = body.data!.id;

    const first = await call<Project>("add_project_media", NAT, { projectId: id, path: path(NAT, id, "a"), width: 1600, height: 1200 });
    expect(first.body.data?.coverPath).toBe(path(NAT, id, "a"));
    const second = await call<Project>("add_project_media", NAT, { projectId: id, path: path(NAT, id, "b") });
    expect(second.body.data?.coverPath).toBe(path(NAT, id, "a"));
    const third = await call<Project>("add_project_media", NAT, { projectId: id, path: path(NAT, id, "c"), isCover: true });
    expect(third.body.data?.coverPath).toBe(path(NAT, id, "c"));
    expect(third.body.data?.media.map((m) => m.path)).toEqual(["a", "b", "c"].map((n) => path(NAT, id, n)));
  });

  it("limits a project to 10 images", async () => {
    const { body } = await createProject(NAT, { title: "Many", fields: ["Packaging"] });
    const id = body.data!.id;
    for (let i = 0; i < 10; i++) {
      expect((await call("add_project_media", NAT, { projectId: id, path: path(NAT, id, `img${i}`) })).status).toBe(200);
    }
    const eleventh = await call("add_project_media", NAT, { projectId: id, path: path(NAT, id, "img10") });
    expect(eleventh.body.error?.code).toBe("too_many_images");
  });

  it("needs an image before publishing", async () => {
    const { body } = await createProject(NAT, { title: "No image", fields: ["Packaging"] });
    const res = await call("publish_project", NAT, { projectId: body.data!.id });
    expect(res.body.error?.code).toBe("needs_image");
  });
});

describe("style breakdown", () => {
  it("adds up to exactly 100 with largest-remainder rounding", async () => {
    // Fresh designer so earlier tests don't affect the counts.
    const SOMSRI = "10000000-0000-0000-0000-000000000004";
    await addUser(db, SOMSRI, "somsri@example.com", "Somsri");
    await call("create_designer_profile", SOMSRI, { headline: "Packaging", primaryField: "packaging" });

    // 6 tags: Packaging ×3, Branding, Typography, Illustration → 50 / 17 / 17 / 16
    await publishedProject(SOMSRI, ["Packaging", "Branding"]);
    await publishedProject(SOMSRI, ["Packaging", "Typography"]);
    const third = await publishedProject(SOMSRI, ["Packaging", "Illustration"]);

    const portfolio = await call<{ breakdown: { field: string; pct: number }[] }>("my_projects", SOMSRI, {});
    const breakdown = portfolio.body.data!.breakdown;
    expect(breakdown[0]).toEqual({ field: "Packaging", pct: 50 });
    expect(breakdown.reduce((sum, b) => sum + b.pct, 0)).toBe(100);
    expect(breakdown.map((b) => b.pct).sort((a, b) => b - a)).toEqual([50, 17, 17, 16]);

    // Deleting a project recomputes it.
    await call("delete_project", SOMSRI, { projectId: third });
    const after = await call<{ breakdown: { field: string; pct: number }[] }>("my_projects", SOMSRI, {});
    expect(after.body.data!.breakdown).toEqual([
      { field: "Packaging", pct: 50 },
      { field: "Branding", pct: 25 },
      { field: "Typography", pct: 25 },
    ]);
  });
});

describe("feed", () => {
  it("is public, newest first, published only, with designer cards", async () => {
    const id = await publishedProject(PAVINA, ["Branding", "Art Direction"], "Silk Route");
    await createProject(PAVINA, { title: "Secret draft", fields: ["Branding"] });

    const feed = await call<Feed>("dispatch", "feed", null, {});
    expect(feed.status).toBe(200);
    const items = feed.body.data!.items;
    expect(items[0].id).toBe(id);
    expect(items.some((p) => (p as unknown as { title: string }).title === "Secret draft")).toBe(false);
    // 50 / 50: ties follow the taxonomy order (Branding before Art Direction).
    expect(items[0].designer).toMatchObject({ name: "Pavina Tangman", fields: ["Branding", "Art Direction"] });
  });

  it("filters by field label or code and rejects unknown fields", async () => {
    const byLabel = await call<Feed>("feed", null, { field: "Art Direction" });
    const byCode = await call<Feed>("feed", null, { field: "art-direction" });
    expect(byLabel.body.data!.items.length).toBeGreaterThan(0);
    expect(byLabel.body.data!.items.map((p) => p.id)).toEqual(byCode.body.data!.items.map((p) => p.id));
    expect(byLabel.body.data!.items.every((p) => p.fields.includes("Art Direction"))).toBe(true);
    expect((await call("feed", null, { field: "Knitting" })).status).toBe(400);
    expect((await call("feed", null, { limit: "lots" })).status).toBe(400);
  });

  it("pages with a cursor without gaps or repeats", async () => {
    const all = (await call<Feed>("feed", null, { limit: 60 })).body.data!.items.map((p) => p.id);
    expect(all.length).toBeGreaterThanOrEqual(3);

    const seen: string[] = [];
    let cursor: unknown = undefined;
    for (let page = 0; page < 10; page++) {
      const res: Envelope<Feed> = await call<Feed>("feed", null, cursor ? { limit: 2, cursor } : { limit: 2 });
      seen.push(...res.body.data!.items.map((p) => p.id));
      cursor = res.body.data!.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual(all);
  });
});

describe("my_projects and delete_project", () => {
  it("shows drafts and totals to the owner only", async () => {
    const mine = await call<{ projects: Project[]; totals: Record<string, number> }>("my_projects", NAT, {});
    expect(mine.status).toBe(200);
    expect(mine.body.data!.projects.some((p) => p.status === "draft")).toBe(true);
    expect(mine.body.data!.totals.drafts).toBeGreaterThan(0);
    expect((await call("my_projects", HR, {})).status).toBe(403);
  });

  it("deletes only your own project and returns its file paths", async () => {
    const { body } = await createProject(NAT, { title: "Delete me", fields: ["Packaging"] });
    const id = body.data!.id;
    await call("add_project_media", NAT, { projectId: id, path: path(NAT, id) });

    expect((await call("delete_project", PAVINA, { projectId: id })).status).toBe(404);
    const res = await call<{ deleted: string; mediaPaths: string[] }>("delete_project", NAT, { projectId: id });
    expect(res.body.data).toEqual({ deleted: id, mediaPaths: [path(NAT, id)] });
    expect((await call("delete_project", NAT, { projectId: id })).status).toBe(404);
  });
});

describe("dispatch and access", () => {
  it("serves the feed signed out but protects everything else", async () => {
    expect((await call("dispatch", "feed", null, {})).status).toBe(200);
    for (const endpoint of ["my_projects", "create_project", "add_project_media", "publish_project", "delete_project"]) {
      expect((await call("dispatch", endpoint, null, {})).status).toBe(401);
    }
  });

  it("lets n8n_api use dispatch but not the new tables or functions", async () => {
    await db.exec("set role n8n_api");
    try {
      expect((await call("dispatch", "feed", null, {})).status).toBe(200);
      await expect(call("feed", null, {})).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.projects")).rejects.toThrow(/permission denied/);
      await expect(db.query("select matching.recompute_breakdown(null)")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
  });

  it("lets users upload only into their own storage folder", async () => {
    const bucket = await db.query<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'project-media'",
    );
    expect(bucket.rows[0]).toMatchObject({ public: true, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] });
    expect(Number(bucket.rows[0].file_size_limit)).toBe(10 * 1024 * 1024);

    await asUser(db, NAT, async () => {
      await db.query("insert into storage.objects (bucket_id, name) values ('project-media', $1)", [`${NAT}/p1/a.jpg`]);
      await expect(
        db.query("insert into storage.objects (bucket_id, name) values ('project-media', $1)", [`${PAVINA}/p1/a.jpg`]),
      ).rejects.toThrow(/row-level security/);
    });
  });
});
