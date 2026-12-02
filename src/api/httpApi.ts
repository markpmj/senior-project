// KansoApi over the backend API — names each operation by its REST-style path
// and maps the wire shapes to the UI's types (docs/ARCHITECTURE.md §10).
// The `client` decides how the path is sent:
//   VITE_API_MODE=supabase → rpcClient.ts: the kanso_api RPC (no n8n)
//   VITE_API_MODE=http     → apiClient.ts: the legacy n8n webhooks, limited to
//                            LIVE_OPERATIONS (src/api/index.ts)

import { DEFAULT_COVER } from "../lib/covers.ts";
import type { ApiClient } from "./apiClient.ts";
import type {
  Applicant,
  Candidate,
  Dashboard,
  Designer,
  DesignerSummary,
  KansoApi,
  MyPortfolio,
  MyProject,
  Project,
  ShortlistEntry,
  StyleSlice,
  UploadedImage,
} from "./types.ts";

// ── Wire shapes (what kanso_api / api.dispatch returns) ────────────────────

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

/** A candidate's designer: project covers come as storage paths. */
interface WireDesigner extends Omit<Designer, "projects"> {
  projects: {
    id: string;
    title: string;
    fields: string[];
    coverPath: string | null;
    coverStyle: string | null;
  }[];
}

interface WireCandidate extends Omit<Candidate, "designer"> {
  designer: WireDesigner;
}

interface WireDashboard extends Omit<Dashboard, "candidates"> {
  candidates: WireCandidate[];
}

interface WireApplicant extends Omit<Applicant, "designer"> {
  designer: WireDesigner;
}

interface WireShortlistEntry extends Omit<ShortlistEntry, "designer"> {
  designer: WireDesigner;
}

/** Direct access to Supabase Storage for the signed-in user's files. */
export interface MediaStorage {
  publicUrl(path: string): string;
  upload(projectId: string, file: File): Promise<UploadedImage>;
  remove(paths: string[]): Promise<void>;
}

export function createHttpApi(client: ApiClient, storage: MediaStorage): KansoApi {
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

  const toDesigner = (d: WireDesigner): Designer => ({
    ...d,
    projects: d.projects.map((p) => ({
      id: p.id,
      title: p.title,
      fields: p.fields,
      cover: p.coverStyle ?? DEFAULT_COVER,
      coverImage: p.coverPath ? storage.publicUrl(p.coverPath) : null,
    })),
  });

  const toCandidate = (c: WireCandidate): Candidate => ({ ...c, designer: toDesigner(c.designer) });
  const toApplicant = (a: WireApplicant): Applicant => ({ ...a, designer: toDesigner(a.designer) });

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
    createProject: async (input) =>
      toMyProject(await client.post<WireMyProject>("/projects", input)),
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

    // Phase 3 — roles and matching (role ids go in the query or body)
    getJobs: ({ filter }) => client.get("/jobs", { filter }),
    getMatchedForYou: () => client.get("/jobs", { sort: "match", limit: 3 }),
    getMyRoles: () => client.get("/roles/mine"),
    createRole: (input) => client.post("/roles", input),
    closeRole: (roleId) => client.post("/roles/close", { roleId }),
    getDashboard: async (roleId) => {
      const data = await client.get<WireDashboard>("/dashboard", { roleId });
      return { ...data, candidates: data.candidates.map(toCandidate) };
    },
    searchTalent: async ({ roleId, field, openOnly, minScore, q }) => {
      const list = await client.get<WireCandidate[]>("/talent", {
        roleId,
        field,
        openOnly: openOnly || undefined,
        minScore,
        q: q?.trim(),
      });
      return list.map(toCandidate);
    },

    // Phase 4 — pipeline (fixed paths, ids in the body or query)
    getMyApplications: () => client.get("/me/applications"),
    applyToRole: (roleId, note) =>
      client.post("/roles/apply", { roleId, note: note?.trim() || undefined }),
    withdrawApplication: (roleId) => client.post("/roles/withdraw", { roleId }),
    setRoleSaved: (roleId, saved) =>
      client.post(saved ? "/roles/save" : "/roles/unsave", { roleId }),
    getApplicants: async (roleId) => {
      const list = await client.get<WireApplicant[]>("/applicants", { roleId });
      return list.map(toApplicant);
    },
    setApplicationStatus: async (applicationId, status) =>
      toApplicant(
        await client.post<WireApplicant>("/applications/status", { applicationId, status }),
      ),
    getShortlists: async ({ roleId }) => {
      const list = await client.get<WireShortlistEntry[]>("/shortlists", { roleId });
      return list.map((s) => ({ ...s, designer: toDesigner(s.designer) }));
    },
    addShortlist: async (body) => {
      await client.post("/shortlists", body);
    },
    removeShortlist: async (body) => {
      await client.post("/shortlists/remove", body);
    },
  };
}
