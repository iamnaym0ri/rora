// Phase 8A — explore screenshots harness.
// Captures one screenshot per surface per viewport. Not a regression test —
// used by Claude Code as visual evidence and iteration feedback loop.

import { test, expect, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady, stabilizeForScreenshot } from "./helpers";

const PHONE_ROOT_SELECTOR = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

const VIEWPORTS = [
  { width: 360, height: 740, label: "360" },
  { width: 390, height: 844, label: "390" },
  { width: 430, height: 932, label: "430" },
];

async function gotoSurface(page: Page, surface: string) {
  await mockAuthenticatedApi(page);
  await page.goto(`/verse/aesthetics/${surface}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
  await stabilizeForScreenshot(page);
}

const SURFACES: Array<[string, string]> = [
  ["feed", "feed"],
  ["explore", "explore"],
  ["messages", "messages"],
  ["profile", "you"],
];

test.describe("phase8a-screenshots-primary", () => {
  for (const vp of VIEWPORTS) {
    test.describe(`viewport ${vp.label}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
      });

      for (const [route, label] of SURFACES) {
        test(`${label} ${vp.label}`, async ({ page }) => {
          await gotoSurface(page, route);
          await page.waitForTimeout(400);
          await page.screenshot({
            path: `tests/visual/__phase8a__/baseline-${label}-${vp.label}.png`,
            fullPage: true,
          });
          await expect(page.locator(PHONE_ROOT_SELECTOR)).toBeVisible();
        });
      }
    });
  }
});

// Auxiliary surfaces — only sampled at 390x844 to stay quick.
test.describe("phase8a-screenshots-aux", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
  });

  test("boards", async ({ page }) => {
    await gotoSurface(page, "profile");
    // Open boards tab via segmented control.
    await page.locator('[data-role="profile-tabs"] button:has-text("Boards")').first().click().catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: `tests/visual/__phase8a__/baseline-boards-390.png`, fullPage: true });
  });

  test("settings", async ({ page }) => {
    await mockAuthenticatedApi(page);
    await page.goto(`/verse/aesthetics/settings`);
    await waitForAppReady(page, PHONE_ROOT_SELECTOR);
    await stabilizeForScreenshot(page);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `tests/visual/__phase8a__/baseline-settings-390.png`, fullPage: true });
  });

  test("room chat detail", async ({ page }) => {
    await gotoSurface(page, "messages");
    // Click the pinned "main" row.
    await page.locator('[data-role="phone-room-row"][data-room-key="main"]').first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(700);
    await page.screenshot({ path: `tests/visual/__phase8a__/baseline-room-chat-390.png`, fullPage: true });
  });

  test("composer", async ({ page }) => {
    await gotoSurface(page, "feed");
    // Click the compose tab.
    await page.locator('[data-role="tabbar"] [data-tab="compose"]').first().click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(700);
    await page.screenshot({ path: `tests/visual/__phase8a__/baseline-composer-390.png`, fullPage: true });
  });
});
