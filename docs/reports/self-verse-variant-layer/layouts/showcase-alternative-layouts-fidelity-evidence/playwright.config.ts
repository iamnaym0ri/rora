import { defineConfig } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: evidenceDir,
  testMatch: "showcase-fidelity.spec.ts",
  outputDir: path.join(evidenceDir, "playwright-artifacts"),
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4193",
    headless: true,
    // A destination the fixture cannot reach (Series index, Materials, denied,
    // loading, fatal) must fail fast: with the default `actionTimeout: 0` every
    // such wait inherits the whole test timeout and the matrix never finishes.
    actionTimeout: 9_000,
    navigationTimeout: 30_000,
    trace: "off",
    video: "off",
  },
  webServer: {
    command: "npm --prefix ../../../../../rora-frontend run dev -- --host 127.0.0.1 --port 4193",
    port: 4193,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
