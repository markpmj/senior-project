import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// In development the browser calls /api/v1 on this server and Vite forwards
// it to the n8n webhooks (N8N_API_URL), so localhost needs no CORS setup.
function n8nProxy(env) {
  if (!env.N8N_API_URL) return undefined;
  const target = new URL(env.N8N_API_URL);
  const prefix = target.pathname.replace(/\/+$/, ""); // e.g. /webhook/api/v1
  return {
    "/api/v1": {
      target: target.origin,
      changeOrigin: true,
      secure: true,
      rewrite: (path) => path.replace(/^\/api\/v1/, prefix),
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    server: { port: 5180, open: true, proxy: n8nProxy(env) },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.js"],
      css: false,
    },
  };
});
