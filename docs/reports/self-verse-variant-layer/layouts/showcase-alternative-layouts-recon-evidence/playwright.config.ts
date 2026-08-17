import { defineConfig } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: evidenceDir,
  testMatch: "showcase-recon.spec.ts",
  outputDir: path.join(evidenceDir, "playwright-artifacts"),
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4187",
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm --prefix ../../../../../rora-frontend run dev -- --host 127.0.0.1 --port 4187",
    port: 4187,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
