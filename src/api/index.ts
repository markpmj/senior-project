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

/**
 * Operations served by the real backend in http mode. Add a phase's list once
 * its n8n workflow is live (check with `npm run check:live`).
 */
export const LIVE_OPERATIONS: readonly Operation[] = [...PHASE_1_OPERATIONS, ...PHASE_2_OPERATIONS];

function createApi(): FolioApi {
  if (import.meta.env.VITE_API_MODE !== "http") return mockApi;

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
