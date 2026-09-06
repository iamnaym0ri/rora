import { defineConfig } from "@playwright/test";

// Keep the visual suite on the same port as the dev server. Defaults to the
// historical 4174; RORA_ADMIN_PORT moves both together when 4174 is taken.
const PORT = Number.parseInt(process.env.RORA_ADMIN_PORT || "", 10) || 4174;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/visual",
  timeout: 120_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx vite --host 127.0.0.1 --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
