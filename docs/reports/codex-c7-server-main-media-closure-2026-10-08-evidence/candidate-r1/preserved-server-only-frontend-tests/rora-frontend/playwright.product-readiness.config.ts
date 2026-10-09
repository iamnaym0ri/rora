import { defineConfig } from "@playwright/test";

// Production-bundle integration checks. All authenticated traffic in these
// existing fixtures is synthetic; live acceptance is a separate evidence tier.
export default defineConfig({
  testDir: "./tests/visual",
  testMatch: [
    "main-retirement-c4.spec.ts",
    "mobile-profile-phase5.spec.ts",
    "mobile-settings-phase5.spec.ts",
    "mobile-feed-phase2.spec.ts",
  ],
  grep: /retired Main entry points|Verse creation stays reachable|inbox r2 opening|tabs render and switch|edit profile sheet opens and closes|share sheet opens and closes|public \/ other profile is phone-safe|private \/ redacted profile renders intentionally|privacy group opens and exposes real controls|connected accounts, legal and session rows are reachable|feed auto-loads older packets|feed empty state remains dock-safe/,
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4188", headless: true, trace: "retain-on-failure" },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4188 --strictPort",
    port: 4188,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
