import { defineConfig } from "@playwright/test";

// The suite runs against the production build under its real base (/landing/, as rorasocial.com serves it), not the
// dev server: base-path and CSP problems only show up there. The build goes to node_modules/.pw-dist (ignored).
export default defineConfig({
  testDir: "./tests/visual",
  timeout: 120_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4178/landing/",
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "npx vite build --outDir node_modules/.pw-dist --emptyOutDir && npx vite preview --outDir node_modules/.pw-dist --host 127.0.0.1 --port 4178 --strictPort",
    url: "http://127.0.0.1:4178/landing/",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
