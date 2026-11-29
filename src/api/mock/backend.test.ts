import { beforeEach, describe, expect, it } from "vitest";
import { mockApi, resetMockStore } from "./backend.ts";

beforeEach(() => resetMockStore());

describe("mock backend", () => {
  it("shortlist scores match the dashboard scores for the same pair", async () => {
    const shortlists = await mockApi.getShortlists({ roleId: null });
    for (const entry of shortlists) {
      const dashboard = await mockApi.getDashboard(entry.role.id);
      const candidate = dashboard.candidates.find((c) => c.designer.id === entry.designer.id);
      expect(candidate?.score).toBe(entry.score);
    }
  });

  it("dashboard shortlisted count and My Roles counts come from the same data", async () => {
    const dashboard = await mockApi.getDashboard("packaging-designer");
    const mine = await mockApi.getMyRoles();
    const packaging = mine.find((r) => r.id === "packaging-designer");

    expect(dashboard.stats.shortlisted).toBe(1);
    expect(dashboard.funnel.shortlisted).toBe(1);
    expect(packaging?.shortlisted).toBe(1);
    expect(packaging?.screened).toBe(dashboard.funnel.cleared);
  });

  it("adding to a shortlist updates candidates, counts and the shortlist", async () => {
    await mockApi.addShortlist({ roleId: "packaging-designer", designerId: "pavina" });
    await mockApi.addShortlist({ roleId: "packaging-designer", designerId: "pavina" }); // idempotent

    const dashboard = await mockApi.getDashboard("packaging-designer");
    expect(dashboard.stats.shortlisted).toBe(2);
    expect(dashboard.candidates.find((c) => c.designer.id === "pavina")?.shortlisted).toBe(true);

    const entries = await mockApi.getShortlists({ roleId: "packaging-designer" });
    expect(entries.map((e) => e.designer.id).sort()).toEqual(["nat", "pavina"]);
  });

  it("ranks candidates by score, highest first", async () => {
    const { candidates } = await mockApi.getDashboard("product-designer");
    const scores = candidates.map((c) => c.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(candidates[0].designer.id).toBe("meena");
  });

  it("applying and saving show up in applications; applying twice is a conflict", async () => {
    await mockApi.applyToRole("brand-designer");
    await mockApi.setRoleSaved("motion-designer", true);

    const apps = await mockApi.getMyApplications();
    expect(apps.applied.map((j) => j.id)).toEqual(["brand-designer"]);
    expect(apps.saved.map((j) => j.id)).toEqual(["motion-designer"]);

    await expect(mockApi.applyToRole("brand-designer")).rejects.toMatchObject({ status: 409 });

    await mockApi.setRoleSaved("motion-designer", false);
    expect((await mockApi.getMyApplications()).saved).toEqual([]);
  });

  it("filters jobs by employment type and remote", async () => {
    const freelance = await mockApi.getJobs({ filter: "freelance" });
    const remote = await mockApi.getJobs({ filter: "remote" });
    expect(freelance.every((j) => j.employmentType === "Freelance")).toBe(true);
    expect(remote.every((j) => j.remote)).toBe(true);
    expect((await mockApi.getJobs({ filter: "all" })).length).toBe(5);
  });

  it("searches talent by field, open-to-work, minimum score and text", async () => {
    const byField = await mockApi.searchTalent({ roleId: "packaging-designer", field: "Motion" });
    expect(byField.every((c) => c.designer.fields.includes("Motion"))).toBe(true);

    const high = await mockApi.searchTalent({ roleId: "product-designer", minScore: 80 });
    expect(high.every((c) => c.score >= 80)).toBe(true);

    const text = await mockApi.searchTalent({ roleId: "packaging-designer", q: "chiang mai" });
    expect(text).toEqual([]); // location is not part of the text search
    const byName = await mockApi.searchTalent({ roleId: "packaging-designer", q: "natwadee" });
    expect(byName.map((c) => c.designer.id)).toEqual(["nat"]);
  });

  it("embeds the designer in feed projects and filters by field", async () => {
    const feed = await mockApi.getFeed({ field: "Packaging" });
    expect(feed.length).toBeGreaterThan(0);
    expect(feed.every((p) => p.fields.includes("Packaging"))).toBe(true);
    expect(feed[0].designer.name).toBeTruthy();
  });

  it("returns 404 for unknown roles", async () => {
    await expect(mockApi.getDashboard("nope")).rejects.toMatchObject({ status: 404 });
  });

  it("never exposes a real person's details for the demo user", async () => {
    const me = await mockApi.getMe();
    expect(me.profile.email).toBe("demo@folio.example");
  });

  it("gives the demo account both a designer profile and a company", async () => {
    const me = await mockApi.getMe();
    expect(me.designer).not.toBeNull();
    expect(me.companies).toHaveLength(1);
  });

  it("onboards a fresh account like the real API", async () => {
    const empty = await mockApi.getMe();
    resetMockStore({ ...empty, designer: null, companies: [] });

    await expect(mockApi.updateMe({ activeView: "recruiter" })).rejects.toMatchObject({
      status: 403,
      code: "no_company",
    });
    await expect(
      mockApi.createDesignerProfile({ headline: " ", primaryField: "packaging" }),
    ).rejects.toMatchObject({ status: 400, code: "invalid_headline" });

    const designer = await mockApi.createDesignerProfile({
      displayName: "Natwadee Srisuk",
      headline: "Packaging designer",
      primaryField: "packaging",
      ratePerDay: 3200,
    });
    expect(designer.designer?.primaryField).toBe("packaging");
    expect(designer.profile).toMatchObject({ initials: "NS", activeView: "designer" });
    await expect(
      mockApi.createDesignerProfile({ headline: "Again", primaryField: "branding" }),
    ).rejects.toMatchObject({ status: 409 });

    const recruiter = await mockApi.createCompany({ name: "Siam Kitchen Co." });
    expect(recruiter.companies[0]).toMatchObject({ initials: "SK", memberRole: "owner" });
    expect(recruiter.profile.activeView).toBe("recruiter");

    // Returned objects are copies: changing them doesn't change the account.
    recruiter.companies.pop();
    expect((await mockApi.getMe()).companies).toHaveLength(1);
  });
});

describe("mock pipeline", () => {
  it("applies with a note, withdraws and applies again, keeping the timeline", async () => {
    await expect(mockApi.applyToRole("brand-designer", "x".repeat(501))).rejects.toMatchObject({
      code: "too_long",
    });
    const job = await mockApi.applyToRole("brand-designer", "  Hello  ");
    expect(job).toMatchObject({
      applied: true,
      application: { status: "applied", coverNote: "Hello" },
    });

    const withdrawn = await mockApi.withdrawApplication("brand-designer");
    expect(withdrawn).toMatchObject({ applied: false, application: { status: "withdrawn" } });

    const again = await mockApi.applyToRole("brand-designer");
    expect(again.application!.events.map((e) => e.to)).toEqual(["applied", "withdrawn", "applied"]);
  });

  it("can't apply to or save a closed role", async () => {
    await mockApi.closeRole("motion-designer");
    await expect(mockApi.applyToRole("motion-designer")).rejects.toMatchObject({ status: 404 });
    await expect(mockApi.setRoleSaved("motion-designer", true)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("lets the recruiter move applicants along, and the designer sees it", async () => {
    const seeded = await mockApi.getApplicants("packaging-designer");
    expect(seeded.map((a) => a.designer.id)).toEqual(["nat", "arunee"]); // best match first

    await mockApi.applyToRole("packaging-designer", "Pick me");
    const mine = (await mockApi.getApplicants("packaging-designer")).find(
      (a) => a.designer.id === "demo-user",
    )!;
    await expect(mockApi.setApplicationStatus(mine.id, "applied" as never)).rejects.toMatchObject({
      code: "invalid_status",
    });
    await mockApi.setApplicationStatus(mine.id, "interview");

    const job = (await mockApi.getMyApplications()).applied[0];
    expect(job.application).toMatchObject({ status: "interview" });
    expect(job.application!.events.map((e) => e.to)).toEqual(["applied", "interview"]);

    await mockApi.setApplicationStatus(mine.id, "hired");
    await expect(mockApi.withdrawApplication("packaging-designer")).rejects.toMatchObject({
      code: "cannot_withdraw",
    });
  });

  it("counts applicants and shortlists; shortlists can be removed", async () => {
    const before = (await mockApi.getMyRoles()).find((r) => r.id === "packaging-designer")!;
    expect(before).toMatchObject({ applicants: 2, shortlisted: 1 });

    await mockApi.addShortlist({
      roleId: "packaging-designer",
      designerId: "arunee",
      note: "Strong zines",
    });
    const entries = await mockApi.getShortlists({ roleId: "packaging-designer" });
    expect(entries[0]).toMatchObject({ designer: { id: "arunee" }, note: "Strong zines" });

    await mockApi.removeShortlist({ roleId: "packaging-designer", designerId: "arunee" });
    expect((await mockApi.getDashboard("packaging-designer")).stats).toMatchObject({
      shortlisted: 1,
      applicants: 2,
    });
  });
});

describe("mock roles and matching", () => {
  const png = () =>
    new File([new Uint8Array([137, 80, 78, 71])], "work.png", { type: "image/png" });
  const input = {
    title: "Packaging lead",
    employmentType: "full_time" as const,
    location: "Bangkok",
    salaryMin: 50000,
    salaryMax: 70000,
    fields: ["Packaging", "Branding"],
  };

  it("validates roles like the real API", async () => {
    await expect(mockApi.createRole({ ...input, title: " " })).rejects.toMatchObject({
      code: "invalid_title",
    });
    await expect(mockApi.createRole({ ...input, fields: [] })).rejects.toMatchObject({
      code: "invalid_fields",
    });
    await expect(
      mockApi.createRole({ ...input, salaryMin: 9, salaryMax: 1 }),
    ).rejects.toMatchObject({
      code: "invalid_salary",
    });
    const me = await mockApi.getMe();
    resetMockStore({ ...me, companies: [] });
    await expect(mockApi.createRole(input)).rejects.toMatchObject({
      status: 403,
      code: "no_company",
    });
  });

  it("posts a live role that shows up first everywhere", async () => {
    const role = await mockApi.createRole(input);
    expect(role).toMatchObject({
      live: true,
      salary: "฿50,000 – 70,000 / month",
      fields: ["Branding", "Packaging"],
    });
    expect((await mockApi.getMyRoles())[0].id).toBe(role.id);
    expect((await mockApi.getJobs({ filter: "all" })).some((j) => j.id === role.id)).toBe(true);
    expect((await mockApi.getDashboard(role.id)).candidates.length).toBeGreaterThan(0);
  });

  it("closing a role hides it and stops matching", async () => {
    const role = await mockApi.createRole(input);
    const closed = await mockApi.closeRole(role.id);
    expect(closed).toMatchObject({ live: false, status: "closed", screened: 0 });
    expect((await mockApi.getJobs({ filter: "all" })).some((j) => j.id === role.id)).toBe(false);
    expect((await mockApi.getDashboard(role.id)).candidates).toEqual([]);
    const mine = await mockApi.getMyRoles();
    expect(mine[mine.length - 1].id).toBe(role.id); // closed roles last
  });

  it("matches jobs against the user's own published work", async () => {
    expect((await mockApi.getJobs({ filter: "all" })).every((j) => j.match === null)).toBe(true);

    const draft = await mockApi.createProject({ title: "Chips", fields: ["UI/UX", "Motion"] });
    await mockApi.addProjectMedia(draft.id, await mockApi.uploadProjectImage(draft.id, png()));
    await mockApi.publishProject(draft.id);

    const jobs = await mockApi.getJobs({ filter: "all" });
    expect(jobs[0]).toMatchObject({
      title: "Product designer",
      match: { score: 99, tier: "strong" },
    });
    expect(jobs[0].match!.explanation).toMatch(/^Your UI\/UX and Motion work fits this brief/);
    expect((await mockApi.getMatchedForYou())[0].title).toBe("Product designer");
  });
});

describe("mock portfolio", () => {
  const png = (name = "work.png") =>
    new File([new Uint8Array([137, 80, 78, 71])], name, { type: "image/png" });

  it("starts empty, like a fresh account", async () => {
    const portfolio = await mockApi.getMyPortfolio();
    expect(portfolio.projects).toEqual([]);
    expect(portfolio.breakdown).toEqual([]);
    expect(portfolio.totals).toEqual({ published: 0, drafts: 0, views: 0, appreciations: 0 });
  });

  it("validates new projects like the real API", async () => {
    await expect(mockApi.createProject({ title: " ", fields: ["Branding"] })).rejects.toMatchObject(
      {
        code: "invalid_title",
      },
    );
    await expect(mockApi.createProject({ title: "X", fields: [] })).rejects.toMatchObject({
      code: "invalid_fields",
    });
    await expect(mockApi.createProject({ title: "X", fields: ["Knitting"] })).rejects.toMatchObject(
      {
        code: "invalid_fields",
      },
    );
  });

  it("creates, uploads, publishes and shows the project at the top of Discover", async () => {
    const draft = await mockApi.createProject({
      title: "Mango Chili",
      fields: ["Packaging", "Branding"],
    });
    expect(draft.fields).toEqual(["Branding", "Packaging"]); // taxonomy order
    await expect(mockApi.publishProject(draft.id)).rejects.toMatchObject({ code: "needs_image" });

    const upload = await mockApi.uploadProjectImage(draft.id, png());
    expect(upload.path).toMatch(new RegExp(`^demo-user/${draft.id}/[A-Za-z0-9_-]+\\.png$`));
    const withImage = await mockApi.addProjectMedia(draft.id, upload);
    expect(withImage.coverImage).toBeTruthy();

    const published = await mockApi.publishProject(draft.id);
    expect(published.status).toBe("published");

    const feed = await mockApi.getFeed({});
    expect(feed[0]).toMatchObject({
      id: draft.id,
      title: "Mango Chili",
      designer: { name: "Demo User" },
    });
    const portfolio = await mockApi.getMyPortfolio();
    expect(portfolio.breakdown).toEqual([
      { field: "Branding", pct: 50 },
      { field: "Packaging", pct: 50 },
    ]);
    expect(portfolio.totals.published).toBe(1);
  });

  it("rejects bad uploads and unknown paths", async () => {
    const draft = await mockApi.createProject({ title: "X", fields: ["Branding"] });
    const gif = new File([new Uint8Array([1])], "anim.gif", { type: "image/gif" });
    await expect(mockApi.uploadProjectImage(draft.id, gif)).rejects.toMatchObject({
      code: "invalid_image",
    });
    await expect(
      mockApi.addProjectMedia(draft.id, {
        path: `demo-user/${draft.id}/never-uploaded.png`,
        width: 1,
        height: 1,
      }),
    ).rejects.toMatchObject({ code: "invalid_path" });
  });

  it("deletes a project and removes it from Discover", async () => {
    const draft = await mockApi.createProject({ title: "Gone soon", fields: ["Motion"] });
    await mockApi.addProjectMedia(draft.id, await mockApi.uploadProjectImage(draft.id, png()));
    await mockApi.publishProject(draft.id);
    await mockApi.deleteProject(draft.id);
    expect((await mockApi.getFeed({})).some((p) => p.id === draft.id)).toBe(false);
    expect((await mockApi.getMyPortfolio()).projects).toEqual([]);
    await expect(mockApi.deleteProject(draft.id)).rejects.toMatchObject({ status: 404 });
  });
});
