import { defineConfig } from "../../../../../rora-frontend/node_modules/@playwright/test/index.mjs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: evidenceDir,
  testMatch: /showcase-empty-(states|presets|metrics)\.spec\.ts/,
  // each spec owns its own ledger; both append,
  outputDir: path.join(evidenceDir, "playwright-artifacts"),
  timeout: 180_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4194",
    headless: true,
    // A posture the fixture deliberately never resolves (the held load) must fail
    // fast rather than inherit the whole test timeout on every wait.
    actionTimeout: 9_000,
    navigationTimeout: 30_000,
    trace: "off",
    video: "off",
  },
  webServer: {
    command: "npm --prefix ../../../../../rora-frontend run dev -- --host 127.0.0.1 --port 4194",
    port: 4194,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
