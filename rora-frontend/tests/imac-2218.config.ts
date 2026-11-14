import { defineConfig } from "@playwright/test";

// Release 2.2.18 iMac checks: the real screens, mocked APIs, phone sizes in WebKit and Chromium.
export default defineConfig({
  testDir: "./imac-2218",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4220", headless: true, viewport: { width: 414, height: 896 }, deviceScaleFactor: 2, hasTouch: true },
  projects: [
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "chromium", use: { browserName: "chromium" } },
  ],
  webServer: {
    command: "npx vite --config vite.website.config.mjs --host 127.0.0.1 --port 4220 --strictPort",
    cwd: "..",
    port: 4220,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
