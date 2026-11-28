/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "mock" (default) or "http" */
  readonly VITE_API_MODE?: "mock" | "http";
  /** n8n webhook base, e.g. https://n8n.example.com/webhook/api/v1 */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
