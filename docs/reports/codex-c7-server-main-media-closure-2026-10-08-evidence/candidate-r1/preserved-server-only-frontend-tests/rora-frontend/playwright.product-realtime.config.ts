import { defineConfig } from "@playwright/test";

// These fixtures require the explicit realtime API origin. They run the same
// reviewed source with synthetic API/SSE responses and public local settings.
export default defineConfig({
  testDir: "./tests/visual",
  testMatch: ["messages-read-credit.spec.ts", "messages-realtime-polling.spec.ts"],
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4189", headless: true, trace: "retain-on-failure" },
  webServer: {
    command: "VITE_RORA_REALTIME=1 VITE_BACKEND_URL=http://127.0.0.1:4189 npm run dev -- --host 127.0.0.1 --port 4189 --strictPort",
    port: 4189,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
