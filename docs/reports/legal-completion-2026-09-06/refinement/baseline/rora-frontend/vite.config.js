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
    // WSL native fs supports inotify — polling is only needed when working
    // from /mnt/c (Windows fs). Opt into polling via VITE_USE_POLLING=1 if
    // the tree ever moves to a mounted Windows path. Default off keeps CPU
    // free for the backend instead of pinning a core scanning files.
    watch: process.env.VITE_USE_POLLING === "1"
      ? { usePolling: true, interval: 1000 }
      : { usePolling: false },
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
