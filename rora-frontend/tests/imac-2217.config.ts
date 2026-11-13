import { defineConfig, devices } from "@playwright/test";

// Release 2.2.17 iMac checks: the real screens, mocked APIs, iPhone 11 size in WebKit and Chromium.
export default defineConfig({
  testDir: "./imac-2217",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4219", headless: true, viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, hasTouch: true },
  projects: [
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "chromium", use: { browserName: "chromium" } },
  ],
  webServer: {
    command: "npx vite --config vite.website.config.mjs --host 127.0.0.1 --port 4219 --strictPort",
    cwd: "..",
    port: 4219,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
