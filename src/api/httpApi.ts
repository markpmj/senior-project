// FolioApi over HTTP — maps each operation to its n8n webhook endpoint
// (docs/ARCHITECTURE.md §10, docs/phase-1-setup.md, docs/phase-2-setup.md).
// With VITE_API_MODE=http only the operations listed in LIVE_OPERATIONS
// (src/api/index.ts) use it; the rest stay mocked until their phase.

import { DEFAULT_COVER } from "../lib/covers.ts";
import type { ApiClient, Query } from "./apiClient.ts";
import type {
  DesignerSummary,
  FolioApi,
  JobFilter,
  MyPortfolio,
  MyProject,
  Project,
  StyleSlice,
  UploadedImage,
} from "./types.ts";

const JOB_FILTER_QUERY: Record<JobFilter, Query> = {
  all: {},
  full_time: { type: "full_time" },
  freelance: { type: "freelance" },
  remote: { remote: true },
};

const id = (value: string) => encodeURIComponent(value);

// ── Wire shapes (what n8n returns) ─────────────────────────────────────────

interface WireFeedItem {
  id: string;
  title: string;
  description: string;
  role: string;
  tools: string[];
  linkUrl: string | null;
  fields: string[];
  coverPath: string | null;
  coverStyle: string | null;
  appreciations: number;
  views: number;
  fieldDepth: number;
  publishedAt: string;
  designer: DesignerSummary;
}

interface WireMyProject {
  id: string;
  title: string;
  description: string;
  role: string;
  tools: string[];
  linkUrl: string | null;
  fields: string[];
  status: "draft" | "published";
  coverPath: string | null;
  coverStyle: string | null;
  media: { id: string; path: string; width: number | null; height: number | null }[];
  appreciations: number;
  views: number;
  publishedAt: string | null;
  createdAt: string;
}

interface WirePortfolio {
  projects: WireMyProject[];
  breakdown: StyleSlice[];
  totals: MyPortfolio["totals"];
}

/** Direct access to Supabase Storage for the signed-in user's files. */
export interface MediaStorage {
  publicUrl(path: string): string;
  upload(projectId: string, file: File): Promise<UploadedImage>;
  remove(paths: string[]): Promise<void>;
}

export function createHttpApi(client: ApiClient, storage: MediaStorage): FolioApi {
  const toProject = (p: WireFeedItem): Project => ({
    id: p.id,
    title: p.title,
    fields: p.fields,
    cover: p.coverStyle ?? DEFAULT_COVER,
    coverImage: p.coverPath ? storage.publicUrl(p.coverPath) : null,
    designer: p.designer,
    appreciations: p.appreciations,
    views: p.views,
    role: p.role,
    fieldDepth: p.fieldDepth,
    description: p.description,
    tools: p.tools,
    linkUrl: p.linkUrl,
  });

  const toMyProject = (p: WireMyProject): MyProject => ({
    id: p.id,
    title: p.title,
    description: p.description,
    role: p.role,
    tools: p.tools,
    linkUrl: p.linkUrl,
    fields: p.fields,
    status: p.status,
    cover: p.coverStyle ?? DEFAULT_COVER,
    coverImage: p.coverPath ? storage.publicUrl(p.coverPath) : null,
    media: p.media.map((m) => ({ ...m, url: storage.publicUrl(m.path) })),
    appreciations: p.appreciations,
    views: p.views,
    publishedAt: p.publishedAt,
    createdAt: p.createdAt,
  });

  return {
    // Phase 1 — account
    getMe: () => client.get("/me"),
    updateMe: (input) => client.patch("/me", input),
    createDesignerProfile: (input) => client.post("/onboarding/designer", input),
    createCompany: (input) => client.post("/onboarding/company", input),

    // Phase 2 — portfolio
    getFeed: async ({ field }) => {
      const page = await client.get<{ items: WireFeedItem[] }>("/feed", { field, limit: 60 });
      return page.items.map(toProject);
    },
    getMyPortfolio: async () => {
      const data = await client.get<WirePortfolio>("/me/projects");
      return { ...data, projects: data.projects.map(toMyProject) };
    },
    createProject: async (input) => toMyProject(await client.post<WireMyProject>("/projects", input)),
    uploadProjectImage: (projectId, file) => storage.upload(projectId, file),
    // n8n webhooks can't take ids in the path (a `:id` path gets the webhook's
    // internal UUID put in front of it), so the project id goes in the body.
    addProjectMedia: async (projectId, image) =>
      toMyProject(await client.post<WireMyProject>("/projects/media", { ...image, projectId })),
    publishProject: async (projectId) =>
      toMyProject(await client.post<WireMyProject>("/projects/publish", { projectId })),
    deleteProject: async (projectId) => {
      const res = await client.post<{ mediaPaths: string[] }>("/projects/delete", { projectId });
      try {
        await storage.remove(res.mediaPaths);
      } catch (err) {
        // The project is gone either way; a leftover file is only wasted space.
        console.warn("Could not delete project images", err);
      }
    },

    // Later phases (still mocked in http mode — see LIVE_OPERATIONS)
    getJobs: ({ filter }) => client.get("/jobs", JOB_FILTER_QUERY[filter]),
    getMatchedForYou: () => client.get("/jobs", { sort: "match", limit: 3 }),
    getMyApplications: () => client.get("/me/applications"),
    applyToRole: (roleId) => client.post(`/roles/${id(roleId)}/apply`),
    setRoleSaved: (roleId, saved) =>
      saved ? client.put(`/roles/${id(roleId)}/save`) : client.delete(`/roles/${id(roleId)}/save`),
    getMyRoles: () => client.get("/roles/mine"),
    getDashboard: (roleId) => client.get("/dashboard", { roleId }),
    searchTalent: ({ roleId, field, openOnly, minScore, q }) =>
      client.get("/talent", { roleId, field, openOnly, minScore, q }),
    getShortlists: ({ roleId }) => client.get("/shortlists", { roleId }),
    addShortlist: (body) => client.post("/shortlists", body),
  };
}
