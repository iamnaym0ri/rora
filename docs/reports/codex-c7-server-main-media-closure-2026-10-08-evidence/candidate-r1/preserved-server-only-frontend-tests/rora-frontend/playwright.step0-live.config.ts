import { defineConfig } from "@playwright/test";
// Force the deny-by-default HTTP guard in the spec, even without shell flags.
process.env.STEP0_LIVE = "1";
export default defineConfig({
  testDir: "./tests/visual", testMatch: "main-retirement-c4.spec.ts",
  timeout: 60_000, workers: 1, retries: 0, reporter: "list",
  use: { baseURL: "https://rorasocial.com", headless: true, serviceWorkers: "block", trace: "retain-on-failure" },
});
