/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "mock" (default) or "http" */
  readonly VITE_API_MODE?: "mock" | "http";
  /** API base the browser calls: /api/v1 (dev proxy) or a full n8n webhook URL */
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
