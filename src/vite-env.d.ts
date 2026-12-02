/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "supabase" (kanso_api RPC), "mock" (default) or the legacy "http" (n8n webhooks) */
  readonly VITE_API_MODE?: "mock" | "http" | "supabase";
  /** Legacy http mode only: /api/v1 (dev proxy) or a full n8n webhook URL */
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
