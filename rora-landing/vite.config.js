import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Served by the rora website at https://rorasocial.com/landing/ (copied into its build output by
  // rora-frontend/scripts/staticSites.mjs; owner, 30 Nov); landing.rorasocial.com redirects there.
  base: "/landing/",
  plugins: [react()],
});
