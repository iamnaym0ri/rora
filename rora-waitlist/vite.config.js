import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = String(env.VITE_BACKEND_PROXY_TARGET || "http://127.0.0.1:5000").trim();

  return {
    // Served by the rora website at https://rorasocial.com/waitlist/ (copied into its build output by
    // rora-frontend/scripts/staticSites.mjs); join.rorasocial.com redirects there.
    base: "/waitlist/",
    plugins: [react()],
    server: {
      proxy: {
        // Exact path only: the page itself is served under /waitlist/ (base).
        "^/waitlist$": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
