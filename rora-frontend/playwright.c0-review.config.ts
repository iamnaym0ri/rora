import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/visual", testMatch: "main-composer-c0.spec.ts", timeout: 60_000,
  fullyParallel: false, workers: 1, retries: 0, reporter: "list",
  use: { baseURL: "http://127.0.0.1:4187", headless: true, trace: "retain-on-failure" },
  webServer: { command: "npm run preview -- --host 127.0.0.1 --port 4187 --strictPort", port: 4187, reuseExistingServer: false, timeout: 60_000 },
});
