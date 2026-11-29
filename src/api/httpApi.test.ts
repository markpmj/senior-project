import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./apiClient.ts";
import { createHttpApi, type MediaStorage } from "./httpApi.ts";

const BASE = "https://n8n.test/webhook/api/v1";

function setup(routes: Record<string, unknown>) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    calls.push({ method, url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const key = `${method} ${u.replace(BASE, "").split("?")[0]}`;
    if (!(key in routes)) {
      return new Response(JSON.stringify({ error: { code: "x", message: key } }), { status: 404 });
    }
    return new Response(JSON.stringify({ data: routes[key] }), { status: 200 });
  }) as unknown as typeof fetch;

  const storage: MediaStorage = {
    publicUrl: (path) => `https://cdn.test/${path}`,
    upload: vi.fn(async () => ({ path: "u/p/a.jpg", width: 10, height: 10 })),
    remove: vi.fn(async () => {}),
  };
  const api = createHttpApi(createApiClient({ baseUrl: BASE, fetchImpl }), storage);
  return { api, calls, storage };
}

const designer = {
  id: "d1",
  name: "ณัฐวดี",
  nameEn: "Natwadee",
  initials: "ณศ",
  title: "Designer",
  recruiterTitle: "Designer",
  primaryField: "Packaging",
  location: "Bangkok",
  rate: 3200,
  languages: "Thai",
  openToWork: true,
  fields: ["Packaging"],
};

describe("http portfolio API", () => {
  it("maps feed items: image URL when uploaded, gradient fallback otherwise", async () => {
    const { api, calls } = setup({
      "GET /feed": {
        items: [
          {
            id: "p1",
            title: "Uploaded",
            description: "",
            role: "",
            tools: [],
            linkUrl: null,
            fields: ["Packaging"],
            coverPath: "u/p1/a.jpg",
            coverStyle: null,
            appreciations: 0,
            views: 0,
            fieldDepth: 0,
            publishedAt: "x",
            designer,
          },
          {
            id: "p2",
            title: "Demo",
            description: "",
            role: "",
            tools: [],
            linkUrl: null,
            fields: ["Branding"],
            coverPath: null,
            coverStyle: "linear-gradient(red, blue)",
            appreciations: 9,
            views: 99,
            fieldDepth: 70,
            publishedAt: "x",
            designer,
          },
        ],
        nextCursor: null,
      },
    });

    const feed = await api.getFeed({ field: "Packaging" });
    expect(calls[0].url).toBe(`${BASE}/feed?field=Packaging&limit=60`);
    expect(feed[0]).toMatchObject({
      coverImage: "https://cdn.test/u/p1/a.jpg",
      cover: expect.stringContaining("gradient"),
    });
    expect(feed[1]).toMatchObject({
      coverImage: null,
      cover: "linear-gradient(red, blue)",
      designer: { nameEn: "Natwadee" },
    });
  });

  it("adds URLs to every image in the portfolio", async () => {
    const { api } = setup({
      "GET /me/projects": {
        projects: [
          {
            id: "p1",
            title: "T",
            description: "",
            role: "",
            tools: [],
            linkUrl: null,
            fields: ["Packaging"],
            status: "draft",
            coverPath: "u/p1/a.jpg",
            coverStyle: null,
            media: [{ id: "m1", path: "u/p1/a.jpg", width: 10, height: 10 }],
            appreciations: 0,
            views: 0,
            publishedAt: null,
            createdAt: "x",
          },
        ],
        breakdown: [],
        totals: { published: 0, drafts: 1, views: 0, appreciations: 0 },
      },
    });
    const portfolio = await api.getMyPortfolio();
    expect(portfolio.projects[0].media[0].url).toBe("https://cdn.test/u/p1/a.jpg");
    expect(portfolio.projects[0].coverImage).toBe("https://cdn.test/u/p1/a.jpg");
  });

  it("uses the project id in the path and sends the image details", async () => {
    const wireProject = {
      id: "p1",
      title: "T",
      description: "",
      role: "",
      tools: [],
      linkUrl: null,
      fields: [],
      status: "draft",
      coverPath: null,
      coverStyle: null,
      media: [],
      appreciations: 0,
      views: 0,
      publishedAt: null,
      createdAt: "x",
    };
    const { api, calls } = setup({
      "POST /projects/media": wireProject,
      "POST /projects/publish": wireProject,
    });
    await api.addProjectMedia("p1", { path: "u/p1/a.jpg", width: 10, height: 20, isCover: true });
    await api.publishProject("p1");
    // No ids in the path: n8n only matches fixed webhook paths.
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${BASE}/projects/media`,
      body: { projectId: "p1", path: "u/p1/a.jpg", isCover: true },
    });
    expect(calls[1]).toMatchObject({
      method: "POST",
      url: `${BASE}/projects/publish`,
      body: { projectId: "p1" },
    });
  });

  it("deletes the stored images after deleting the project", async () => {
    const { api, calls, storage } = setup({
      "POST /projects/delete": { deleted: "p1", mediaPaths: ["u/p1/a.jpg", "u/p1/b.jpg"] },
    });
    await api.deleteProject("p1");
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${BASE}/projects/delete`,
      body: { projectId: "p1" },
    });
    expect(storage.remove).toHaveBeenCalledWith(["u/p1/a.jpg", "u/p1/b.jpg"]);
  });

  it("still succeeds when cleaning up the files fails", async () => {
    const { api, storage } = setup({
      "POST /projects/delete": { deleted: "p1", mediaPaths: ["u/p1/a.jpg"] },
    });
    vi.mocked(storage.remove).mockRejectedValueOnce(new Error("storage down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(api.deleteProject("p1")).resolves.toBeUndefined();
    warn.mockRestore();
  });

  it("sends role ids in the query or body, never the path", async () => {
    const role = {
      id: "r1",
      title: "T",
      company: "C",
      companyInitials: "C",
      location: "Bangkok",
      employmentType: "Full-time",
      remote: false,
      salary: "",
      fields: [],
      brief: "",
      live: true,
      screened: 0,
      shortlisted: 0,
    };
    const { api, calls } = setup({
      "GET /jobs": [],
      "POST /roles": role,
      "POST /roles/close": role,
      "GET /talent": [],
    });
    await api.getJobs({ filter: "remote" });
    await api.createRole({
      title: "T",
      employmentType: "full_time",
      location: "Bangkok",
      fields: ["Branding"],
    });
    await api.closeRole("r1");
    await api.searchTalent({
      roleId: "r1",
      field: null,
      openOnly: false,
      minScore: 80,
      q: "  nat ",
    });
    expect(calls[0].url).toBe(`${BASE}/jobs?filter=remote`);
    expect(calls[1]).toMatchObject({ method: "POST", url: `${BASE}/roles`, body: { title: "T" } });
    expect(calls[2]).toMatchObject({
      method: "POST",
      url: `${BASE}/roles/close`,
      body: { roleId: "r1" },
    });
    expect(calls[3].url).toBe(`${BASE}/talent?roleId=r1&minScore=80&q=nat`);
  });

  it("gives candidates' project covers image URLs", async () => {
    const wireDesigner = {
      ...designer,
      aiSummary: "",
      bio: "",
      styleBreakdown: [],
      projects: [
        { id: "p1", title: "Up", fields: [], coverPath: "u/p1/a.jpg", coverStyle: null },
        {
          id: "p2",
          title: "Demo",
          fields: [],
          coverPath: null,
          coverStyle: "linear-gradient(red, blue)",
        },
      ],
    };
    const { api, calls } = setup({
      "GET /dashboard": {
        role: {},
        stats: {},
        funnel: {},
        candidates: [
          { designer: wireDesigner, score: 83, tier: "good", explanation: "x", shortlisted: false },
        ],
      },
    });
    const dashboard = await api.getDashboard("r1");
    expect(calls[0].url).toBe(`${BASE}/dashboard?roleId=r1`);
    expect(dashboard.candidates[0].designer.projects).toEqual([
      {
        id: "p1",
        title: "Up",
        fields: [],
        cover: expect.stringContaining("gradient"),
        coverImage: "https://cdn.test/u/p1/a.jpg",
      },
      {
        id: "p2",
        title: "Demo",
        fields: [],
        cover: "linear-gradient(red, blue)",
        coverImage: null,
      },
    ]);
  });

  it("sends pipeline ids in the body or query, never the path", async () => {
    const { api, calls } = setup({
      "POST /roles/apply": {},
      "POST /roles/withdraw": {},
      "POST /roles/unsave": {},
      "POST /applications/status": { designer: { projects: [] } },
      "POST /shortlists/remove": {},
    });
    await api.applyToRole("r1", "  Hi  ");
    await api.applyToRole("r1", "   ");
    await api.withdrawApplication("r1");
    await api.setRoleSaved("r1", false);
    await api.setApplicationStatus("a1", "interview");
    await api.removeShortlist({ roleId: "r1", designerId: "d1" });
    expect(calls.map((c) => [c.method, c.url.replace(BASE, ""), c.body])).toEqual([
      ["POST", "/roles/apply", { roleId: "r1", note: "Hi" }],
      ["POST", "/roles/apply", { roleId: "r1" }],
      ["POST", "/roles/withdraw", { roleId: "r1" }],
      ["POST", "/roles/unsave", { roleId: "r1" }],
      ["POST", "/applications/status", { applicationId: "a1", status: "interview" }],
      ["POST", "/shortlists/remove", { roleId: "r1", designerId: "d1" }],
    ]);
  });

  it("gives applicants' project covers image URLs", async () => {
    const { api, calls } = setup({
      "GET /applicants": [
        {
          id: "a1",
          status: "applied",
          events: [],
          roleId: "r1",
          designer: {
            ...designer,
            projects: [
              { id: "p1", title: "Up", fields: [], coverPath: "u/p1/a.jpg", coverStyle: null },
            ],
          },
        },
      ],
    });
    const list = await api.getApplicants("r1");
    expect(calls[0].url).toBe(`${BASE}/applicants?roleId=r1`);
    expect(list[0].designer.projects[0].coverImage).toBe("https://cdn.test/u/p1/a.jpg");
  });

  it("uploads through storage, not n8n", async () => {
    const { api, calls, storage } = setup({});
    const file = new File([new Uint8Array([1])], "a.jpg", { type: "image/jpeg" });
    await api.uploadProjectImage("p1", file);
    expect(storage.upload).toHaveBeenCalledWith("p1", file);
    expect(calls).toHaveLength(0);
  });
});
