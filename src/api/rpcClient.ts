// Transport for VITE_API_MODE=supabase (docs/ARCHITECTURE.md §4.4, §6.1, §10).
//
// httpApi.ts names every call by a REST-style path ("POST /roles/apply"). Here
// each path is mapped to its kanso_api endpoint and sent straight to Supabase:
//
//   supabase.rpc('kanso_api', { p_endpoint: 'apply_to_role', p_input: { roleId } })
//
// No n8n execution is used. kanso_api answers with the same envelope the n8n
// workflows returned — { status, body: { data } | { error: { code, message } } }
// — which is unwrapped here into data or an ApiError.

import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, type ApiClient, type Query } from "./apiClient.ts";

/** "METHOD /path" → kanso_api endpoint (the same names the n8n Route nodes used). */
export const ROUTES: Readonly<Record<string, string>> = {
  // Phase 1 · accounts
  "GET /me": "get_me",
  "PATCH /me": "update_me",
  "POST /onboarding/designer": "create_designer_profile",
  "POST /onboarding/company": "create_company",
  // Phase 2 · portfolio
  "GET /feed": "feed",
  "GET /me/projects": "my_projects",
  "POST /projects": "create_project",
  "POST /projects/media": "add_project_media",
  "POST /projects/publish": "publish_project",
  "POST /projects/delete": "delete_project",
  // Phase 3 · roles and matching
  "GET /jobs": "jobs",
  "GET /roles/mine": "my_roles",
  "POST /roles": "create_role",
  "POST /roles/close": "close_role",
  "GET /dashboard": "dashboard",
  "GET /talent": "talent",
  // Phase 4 · pipeline
  "GET /me/applications": "my_applications",
  "POST /roles/apply": "apply_to_role",
  "POST /roles/withdraw": "withdraw_application",
  "POST /roles/save": "save_role",
  "POST /roles/unsave": "unsave_role",
  "GET /applicants": "applicants",
  "POST /applications/status": "set_application_status",
  "GET /shortlists": "shortlists",
  "POST /shortlists": "add_shortlist",
  "POST /shortlists/remove": "remove_shortlist",
};

interface RpcResult {
  data: unknown;
  error: { message: string; code?: string } | null;
  status?: number;
}

/** The one RPC this transport makes; injectable for tests. */
export type KansoRpc = (endpoint: string, input: Record<string, unknown>) => PromiseLike<RpcResult>;

export function supabaseRpc(client: SupabaseClient): KansoRpc {
  return (endpoint, input) => client.rpc("kanso_api", { p_endpoint: endpoint, p_input: input });
}

const STATUS_CODES: Record<number, string> = {
  400: "bad_request",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  429: "rate_limited",
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Like a query string: leave out empty values, so "not set" means the same in every transport. */
function compact(query: Query = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

export function createRpcClient(rpc: KansoRpc): ApiClient {
  async function call<T>(method: string, path: string, input: Record<string, unknown>): Promise<T> {
    const endpoint = ROUTES[`${method} ${path}`];
    if (!endpoint)
      throw new ApiError(404, "unknown_route", `No kanso_api endpoint for ${method} ${path}.`);

    let result: RpcResult;
    try {
      result = await rpc(endpoint, input);
    } catch {
      throw new ApiError(0, "network_error", "Could not reach the server.");
    }

    if (result.error) {
      // PostgREST-level failure (function missing, network, …), not an API error.
      const status = result.status && result.status >= 400 ? result.status : 500;
      throw new ApiError(status, "server_error", result.error.message || "Request failed.");
    }

    const envelope = result.data;
    if (!isObject(envelope) || typeof envelope.status !== "number" || !isObject(envelope.body)) {
      throw new ApiError(500, "invalid_response", "Response is missing the kanso_api envelope.");
    }
    const { status, body } = envelope;
    if (status >= 400) {
      const err = isObject(body.error) ? body.error : {};
      throw new ApiError(
        status,
        typeof err.code === "string" ? err.code : (STATUS_CODES[status] ?? "server_error"),
        typeof err.message === "string" ? err.message : "Request failed.",
      );
    }
    return body.data as T;
  }

  const bodyInput = (body: unknown) => (isObject(body) ? body : {});

  return {
    get: <T>(path: string, query?: Query) => call<T>("GET", path, compact(query)),
    post: <T>(path: string, body?: unknown) => call<T>("POST", path, bodyInput(body)),
    put: <T>(path: string, body?: unknown) => call<T>("PUT", path, bodyInput(body)),
    patch: <T>(path: string, body?: unknown) => call<T>("PATCH", path, bodyInput(body)),
    delete: <T>(path: string) => call<T>("DELETE", path, {}),
  };
}
