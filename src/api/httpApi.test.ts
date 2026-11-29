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
    if (!(key in routes)) return new Response(JSON.stringify({ error: { code: "x", message: key } }), { status: 404 });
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
  id: "d1", name: "ณัฐวดี", nameEn: "Natwadee", initials: "ณศ", title: "Designer", recruiterTitle: "Designer",
  primaryField: "Packaging", location: "Bangkok", rate: 3200, languages: "Thai", openToWork: true, fields: ["Packaging"],
};

describe("http portfolio API", () => {
  it("maps feed items: image URL when uploaded, gradient fallback otherwise", async () => {
    const { api, calls } = setup({
      "GET /feed": {
        items: [
          { id: "p1", title: "Uploaded", description: "", role: "", tools: [], linkUrl: null, fields: ["Packaging"],
            coverPath: "u/p1/a.jpg", coverStyle: null, appreciations: 0, views: 0, fieldDepth: 0, publishedAt: "x", designer },
          { id: "p2", title: "Demo", description: "", role: "", tools: [], linkUrl: null, fields: ["Branding"],
            coverPath: null, coverStyle: "linear-gradient(red, blue)", appreciations: 9, views: 99, fieldDepth: 70, publishedAt: "x", designer },
        ],
        nextCursor: null,
      },
    });

    const feed = await api.getFeed({ field: "Packaging" });
    expect(calls[0].url).toBe(`${BASE}/feed?field=Packaging&limit=60`);
    expect(feed[0]).toMatchObject({ coverImage: "https://cdn.test/u/p1/a.jpg", cover: expect.stringContaining("gradient") });
    expect(feed[1]).toMatchObject({ coverImage: null, cover: "linear-gradient(red, blue)", designer: { nameEn: "Natwadee" } });
  });

  it("adds URLs to every image in the portfolio", async () => {
    const { api } = setup({
      "GET /me/projects": {
        projects: [
          { id: "p1", title: "T", description: "", role: "", tools: [], linkUrl: null, fields: ["Packaging"],
            status: "draft", coverPath: "u/p1/a.jpg", coverStyle: null,
            media: [{ id: "m1", path: "u/p1/a.jpg", width: 10, height: 10 }],
            appreciations: 0, views: 0, publishedAt: null, createdAt: "x" },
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
      id: "p1", title: "T", description: "", role: "", tools: [], linkUrl: null, fields: [], status: "draft",
      coverPath: null, coverStyle: null, media: [], appreciations: 0, views: 0, publishedAt: null, createdAt: "x",
    };
    const { api, calls } = setup({ "POST /projects/media": wireProject, "POST /projects/publish": wireProject });
    await api.addProjectMedia("p1", { path: "u/p1/a.jpg", width: 10, height: 20, isCover: true });
    await api.publishProject("p1");
    // No ids in the path: n8n only matches fixed webhook paths.
    expect(calls[0]).toMatchObject({
      method: "POST",
      url: `${BASE}/projects/media`,
      body: { projectId: "p1", path: "u/p1/a.jpg", isCover: true },
    });
    expect(calls[1]).toMatchObject({ method: "POST", url: `${BASE}/projects/publish`, body: { projectId: "p1" } });
  });

  it("deletes the stored images after deleting the project", async () => {
    const { api, calls, storage } = setup({
      "POST /projects/delete": { deleted: "p1", mediaPaths: ["u/p1/a.jpg", "u/p1/b.jpg"] },
    });
    await api.deleteProject("p1");
    expect(calls[0]).toMatchObject({ method: "POST", url: `${BASE}/projects/delete`, body: { projectId: "p1" } });
    expect(storage.remove).toHaveBeenCalledWith(["u/p1/a.jpg", "u/p1/b.jpg"]);
  });

  it("still succeeds when cleaning up the files fails", async () => {
    const { api, storage } = setup({ "POST /projects/delete": { deleted: "p1", mediaPaths: ["u/p1/a.jpg"] } });
    vi.mocked(storage.remove).mockRejectedValueOnce(new Error("storage down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(api.deleteProject("p1")).resolves.toBeUndefined();
    warn.mockRestore();
  });

  it("uploads through storage, not n8n", async () => {
    const { api, calls, storage } = setup({});
    const file = new File([new Uint8Array([1])], "a.jpg", { type: "image/jpeg" });
    await api.uploadProjectImage("p1", file);
    expect(storage.upload).toHaveBeenCalledWith("p1", file);
    expect(calls).toHaveLength(0);
  });
});
