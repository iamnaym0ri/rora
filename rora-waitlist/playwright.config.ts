import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/visual",
  timeout: 120_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4176/waitlist/", // the base the site is built for (vite.config.js)
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4176 --strictPort",
    port: 4176,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
