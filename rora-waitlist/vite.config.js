import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = String(env.VITE_BACKEND_PROXY_TARGET || "http://127.0.0.1:5000").trim();

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/waitlist": {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
