import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            return "vendor";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    watch: {
      usePolling: true,
      interval: 100,
    },
    proxy: {
      "/rora": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/verses": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/api": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/uploads": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
