import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Phase 3 evidence runs on its own port so it can never be served by a dev
// server belonging to another worktree (4173 is shared by the default config
// and is reused when something is already listening there).
const PORT = Number(process.env.RORA_P3_PORT || 4187);

export default defineConfig({
  ...base,
  testMatch: /mobile-phase3-experience\.spec\.ts/,
  use: { ...base.use, baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
