import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Never reuse a server from another worktree (or a forwarded device port).
export default defineConfig({
  ...base,
  timeout: 60_000,
  outputDir: "output/playwright/c7",
  use: { ...base.use, baseURL: "http://127.0.0.1:4187" },
  webServer: {
    command: "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4187 --strictPort",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
