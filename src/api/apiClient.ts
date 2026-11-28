// Thin fetch wrapper for the n8n backend (docs/ARCHITECTURE.md §4.4, §10.1).
//
//   success → { "data": … }                       → resolves with `data`
//   failure → { "error": { "code", "message" } }  → throws ApiError

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export type TokenProvider = () => string | null | Promise<string | null>;

export interface ApiClientOptions {
  /** e.g. https://n8n.example.com/webhook/api/v1 */
  baseUrl: string;
  /** Returns the Supabase access token, or null when signed out. */
  getToken?: TokenProvider;
  /** Called once on a 401; return true after refreshing the session to retry. */
  onUnauthorized?: () => Promise<boolean>;
  fetchImpl?: typeof fetch;
}

type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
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
  return typeof value === "object" && value !== null;
}

function readError(payload: unknown): { code?: string; message?: string } {
  if (!isObject(payload) || !isObject(payload.error)) return {};
  const { code, message } = payload.error;
  return {
    code: typeof code === "string" ? code : undefined,
    message: typeof message === "string" ? message : undefined,
  };
}

export function createApiClient(options: ApiClientOptions) {
  const doFetch: typeof fetch = options.fetchImpl ?? ((...args) => fetch(...args));
  const base = options.baseUrl.replace(/\/+$/, "");

  function buildUrl(path: string, query?: Query): string {
    const url = new URL(base + path, globalThis.location?.origin);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  async function request<T>(
    method: string,
    path: string,
    { query, body }: RequestOptions = {},
    isRetry = false,
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = await options.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res: Response;
    try {
      res = await doFetch(buildUrl(path, query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, "network_error", "Could not reach the server.");
    }

    if (res.status === 401 && !isRetry && options.onUnauthorized) {
      if (await options.onUnauthorized()) return request<T>(method, path, { query, body }, true);
    }

    const text = await res.text();
    let payload: unknown;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        if (res.ok) throw new ApiError(res.status, "invalid_response", "Server returned invalid JSON.");
      }
    }

    if (!res.ok) {
      const err = readError(payload);
      throw new ApiError(
        res.status,
        err.code ?? STATUS_CODES[res.status] ?? "server_error",
        err.message ?? (res.statusText || "Request failed."),
      );
    }

    if (isObject(payload) && "data" in payload) return payload.data as T;
    if (!text) return undefined as T;
    throw new ApiError(res.status, "invalid_response", "Response is missing the data envelope.");
  }

  return {
    get: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
    post: <T>(path: string, body?: unknown) => request<T>("POST", path, { body }),
    put: <T>(path: string, body?: unknown) => request<T>("PUT", path, { body }),
    patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, { body }),
    delete: <T>(path: string) => request<T>("DELETE", path),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
