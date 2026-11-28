// Picks the backend the UI talks to.
//   VITE_API_MODE=mock (default) → in-browser mock built on seed.js
//   VITE_API_MODE=http           → n8n webhooks at VITE_API_BASE_URL

import { createApiClient } from "./apiClient.ts";
import { createHttpApi } from "./httpApi.ts";
import { mockApi } from "./mock/backend.ts";
import type { FolioApi } from "./types.ts";

function createApi(): FolioApi {
  if (import.meta.env.VITE_API_MODE !== "http") return mockApi;

  const baseUrl = import.meta.env.VITE_API_BASE_URL;
  if (!baseUrl) throw new Error("VITE_API_MODE=http requires VITE_API_BASE_URL.");
  // Phase 1 adds getToken / onUnauthorized from the Supabase session.
  return createHttpApi(createApiClient({ baseUrl }));
}

export const api = createApi();
export { ApiError } from "./apiClient.ts";
export type * from "./types.ts";
