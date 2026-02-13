import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      usePolling: true,
      interval: 100,
    },
    proxy: {
      "/verses": {
        target: "http://rora-production-94a0.up.railway.app", // <-- your backend server
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
