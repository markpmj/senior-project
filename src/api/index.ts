// Picks the backend the UI talks to.
//   VITE_API_MODE=mock (default) → everything runs on the in-browser mock
//   VITE_API_MODE=http           → the operations built in n8n so far go to
//                                  VITE_API_BASE_URL; the rest stay mocked
//                                  until their phase lands.

import { getAccessToken, refreshAccessToken, supabase } from "../lib/supabase.ts";
import { createApiClient } from "./apiClient.ts";
import { createHttpApi } from "./httpApi.ts";
import { mockApi } from "./mock/backend.ts";
import type { FolioApi } from "./types.ts";

/** Operations served by n8n today (Phase 1: accounts). Extend per phase. */
export const LIVE_OPERATIONS = [
  "getMe",
  "updateMe",
  "createDesignerProfile",
  "createCompany",
] as const satisfies readonly (keyof FolioApi)[];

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
