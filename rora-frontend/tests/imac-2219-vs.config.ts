import { defineConfig } from "@playwright/test";

// Release 2.2.19 iMac item 19 (Verse Settings): the real pages, every API answered by the fixture, a phone in WebKit.
export default defineConfig({
  testDir: "./imac-2219-vs",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4222", headless: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true },
  projects: [
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: {
    command: "npx vite --config vite.website.config.mjs --host 127.0.0.1 --port 4222 --strictPort",
    cwd: "..",
    port: 4222,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
