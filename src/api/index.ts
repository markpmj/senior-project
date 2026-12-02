// Picks the backend the UI talks to (docs/ARCHITECTURE.md §4.4).
//   VITE_API_MODE=supabase → every operation goes straight to Supabase through
//                            the kanso_api RPC (no n8n executions)
//   VITE_API_MODE=mock     → everything runs on the in-browser mock (default)
//   VITE_API_MODE=http     → legacy: the n8n API workflows of Phases 1–4, for
//                            rollback until they are deleted

import { getAccessToken, refreshAccessToken, supabase } from "../lib/supabase.ts";
import { createApiClient } from "./apiClient.ts";
import { createHttpApi } from "./httpApi.ts";
import { mockApi } from "./mock/backend.ts";
import { createRpcClient, supabaseRpc } from "./rpcClient.ts";
import { createSupabaseStorage } from "./storage.ts";
import type { KansoApi } from "./types.ts";

type Operation = keyof KansoApi;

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
 * Legacy http mode only: the operations whose n8n workflow is live. (In
 * supabase mode every operation is live — kanso_api serves them all.)
 */
export const LIVE_OPERATIONS: readonly Operation[] = [
  ...PHASE_1_OPERATIONS,
  ...PHASE_2_OPERATIONS,
  ...PHASE_3_OPERATIONS,
  ...PHASE_4_OPERATIONS,
];

const MODE = import.meta.env.VITE_API_MODE ?? "mock";
const isLive = (op: Operation) => MODE !== "http" || LIVE_OPERATIONS.includes(op);

/**
 * What the UI may offer. A mocked operation can only act on mocked data, so
 * in http mode Apply / Save / Shortlist stay off while roles are live but the
 * pipeline isn't. Always on in supabase and mock mode.
 */
export const features = {
  pipeline: isLive("applyToRole") || !isLive("getJobs"),
};

function requireSupabase(mode: string) {
  if (!supabase) {
    throw new Error(
      `VITE_API_MODE=${mode} requires VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.`,
    );
  }
  return supabase;
}

function createApi(): KansoApi {
  if (MODE === "supabase") {
    const client = requireSupabase(MODE);
    return createHttpApi(createRpcClient(supabaseRpc(client)), createSupabaseStorage(client));
  }
  if (MODE !== "http") return mockApi;

  const baseUrl = import.meta.env.VITE_API_BASE_URL;
  if (!baseUrl) throw new Error("VITE_API_MODE=http requires VITE_API_BASE_URL.");
  const client = requireSupabase(MODE);

  const http = createHttpApi(
    createApiClient({
      baseUrl,
      getToken: getAccessToken,
      onUnauthorized: refreshAccessToken,
    }),
    createSupabaseStorage(client),
  );

  const live: Partial<KansoApi> = {};
  for (const op of LIVE_OPERATIONS) {
    (live as Record<string, unknown>)[op] = http[op];
  }
  return { ...mockApi, ...live };
}

export const api = createApi();
export { ApiError } from "./apiClient.ts";
export type * from "./types.ts";
