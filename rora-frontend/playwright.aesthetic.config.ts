// Aesthetic Verse desktop/tablet refinement harness (2026-10-09).
//
// Same shape as playwright.config.ts but on its own port so this worktree
// never collides with another checkout's dev server on 4173. Chromium and
// WebKit projects run the same specs; Firefox is opt-in for the desktop-only
// behaviour checks the brief asks for.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/visual",
  testMatch: /aesthetic-(desktop|tablet|large-screen|phone-guard).*\.spec\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4195",
    headless: true,
    trace: "retain-on-failure",
  },
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
    },
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        // Headless Firefox on a machine with no pointing device reports
        // `(hover: none)` and no `(pointer: fine)`, which makes the existing
        // 600–1399px coarse-pointer rule classify a 1280px window as a tablet.
        // A real desktop Firefox reports fine + hover (bit 2 + bit 4 = 6), so
        // the harness pins that. Tablet contexts opt back in via `hasTouch`.
        launchOptions: {
          firefoxUserPrefs: {
            "ui.primaryPointerCapabilities": 6,
            "ui.allPointerCapabilities": 6,
          },
        },
      },
    },
  ],
  webServer: {
    command: "npm run dev -- --host 127.0.0.1 --port 4195",
    port: 4195,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
