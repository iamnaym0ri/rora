import { defineConfig } from "@playwright/test";

// Bounded production-bundle checks; all authenticated HTTP is synthetic.
export default defineConfig({
  testDir: "./tests/visual",
  testMatch: ["main-retirement-c4.spec.ts", "messages-profile-return-history.spec.ts", "inbox-self-verse.spec.ts"],
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4190", headless: true, trace: "retain-on-failure" },
  webServer: { command: "npm run preview -- --host 127.0.0.1 --port 4190 --strictPort", port: 4190, reuseExistingServer: false, timeout: 60_000 },
});
