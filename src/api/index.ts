// Picks the backend the UI talks to.
//   VITE_API_MODE=mock (default) → everything runs on the in-browser mock
//   VITE_API_MODE=http           → the operations built in n8n so far go to
//                                  VITE_API_BASE_URL; the rest stay mocked
//                                  until their phase lands.

import { getAccessToken, refreshAccessToken, supabase } from "../lib/supabase.ts";
import { createApiClient } from "./apiClient.ts";
import { createHttpApi } from "./httpApi.ts";
import { mockApi } from "./mock/backend.ts";
import { createSupabaseStorage } from "./storage.ts";
import type { FolioApi } from "./types.ts";

type Operation = keyof FolioApi;

/** Phase 1 — accounts (workflow "Folio API"). */
export const PHASE_1_OPERATIONS = [
  "getMe",
  "updateMe",
  "createDesignerProfile",
  "createCompany",
] as const satisfies readonly Operation[];

/** Phase 2 — portfolio (workflow "Folio API · Portfolio" + Storage). */
export const PHASE_2_OPERATIONS = [
  "getFeed",
  "getMyPortfolio",
  "createProject",
  "uploadProjectImage",
  "addProjectMedia",
  "publishProject",
  "deleteProject",
] as const satisfies readonly Operation[];

/** Phase 3 — roles and matching (workflow "Folio API · Roles"). */
export const PHASE_3_OPERATIONS = [
  "getJobs",
  "getMatchedForYou",
  "getMyRoles",
  "createRole",
  "closeRole",
  "getDashboard",
  "searchTalent",
] as const satisfies readonly Operation[];

/** Phase 4 — pipeline (workflow "Folio API · Pipeline"). */
export const PHASE_4_OPERATIONS = [
  "getMyApplications",
  "applyToRole",
  "withdrawApplication",
  "setRoleSaved",
  "getApplicants",
  "setApplicationStatus",
  "getShortlists",
  "addShortlist",
  "removeShortlist",
] as const satisfies readonly Operation[];

/**
 * Operations served by the real backend in http mode. Add a phase's list once
 * its n8n workflow is live (check with `npm run check:live`).
 */
export const LIVE_OPERATIONS: readonly Operation[] = [
  ...PHASE_1_OPERATIONS,
  ...PHASE_2_OPERATIONS,
  ...PHASE_3_OPERATIONS,
  ...PHASE_4_OPERATIONS,
];

const HTTP_MODE = import.meta.env.VITE_API_MODE === "http";
const isLive = (op: Operation) => !HTTP_MODE || LIVE_OPERATIONS.includes(op);

/**
 * What the UI may offer. A mocked operation can only act on mocked data, so
 * once roles come from the real backend, Apply / Save / Shortlist (Phase 4)
 * stay off until they are live too.
 */
export const features = {
  pipeline: isLive("applyToRole") || !isLive("getJobs"),
};

function createApi(): FolioApi {
  if (!HTTP_MODE) return mockApi;

  const baseUrl = import.meta.env.VITE_API_BASE_URL;
  if (!baseUrl) throw new Error("VITE_API_MODE=http requires VITE_API_BASE_URL.");
  if (!supabase) {
    throw new Error(
      "VITE_API_MODE=http requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  const http = createHttpApi(
    createApiClient({
      baseUrl,
      getToken: getAccessToken,
      onUnauthorized: refreshAccessToken,
    }),
    createSupabaseStorage(supabase),
  );

  const live: Partial<FolioApi> = {};
  for (const op of LIVE_OPERATIONS) {
    (live as Record<string, unknown>)[op] = http[op];
  }
  return { ...mockApi, ...live };
}

export const api = createApi();
export { ApiError } from "./apiClient.ts";
export type * from "./types.ts";
