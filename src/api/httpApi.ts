// FolioApi over HTTP — maps each operation to its n8n webhook endpoint
// (docs/ARCHITECTURE.md §10.2). With VITE_API_MODE=http only the operations
// listed in LIVE_OPERATIONS (src/api/index.ts) use it; the rest stay mocked.

import type { ApiClient, Query } from "./apiClient.ts";
import type { FolioApi, JobFilter } from "./types.ts";

const JOB_FILTER_QUERY: Record<JobFilter, Query> = {
  all: {},
  full_time: { type: "full_time" },
  freelance: { type: "freelance" },
  remote: { remote: true },
};

const id = (value: string) => encodeURIComponent(value);

export function createHttpApi(client: ApiClient): FolioApi {
  return {
    getMe: () => client.get("/me"),
    updateMe: (input) => client.patch("/me", input),
    createDesignerProfile: (input) => client.post("/onboarding/designer", input),
    createCompany: (input) => client.post("/onboarding/company", input),
    getFeed: ({ field }) => client.get("/feed", { field }),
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
