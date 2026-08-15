// The harness lives in the evidence directory, outside the frontend package.
// Import the already-installed test runner explicitly so the capture remains
// reproducible without retaining a temporary node_modules symlink.
import { defineConfig } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";

export default defineConfig({
  testDir: ".",
  testMatch: "capture-reader-states.spec.ts",
  timeout: 120_000,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  outputDir: "capture-output",
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true,
    trace: "off",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4173",
    port: 4173,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
