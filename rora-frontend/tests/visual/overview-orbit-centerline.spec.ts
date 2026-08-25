import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

async function prepareOverview(page: Page) {
  await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });
  await page.goto("/main/overview");
  await waitForAppReady(page, ".main-cockpit-orbit");
  await expect(page.locator(".main-account-core")).toBeVisible();
  await expect(page.locator(".main-overflow-btn")).toBeVisible();
}

async function expectSharedCenterline(page: Page) {
  const metrics = await page.locator(".main-account-core-stack").evaluate((stack) => {
    const avatar = stack.querySelector(".main-account-core")?.getBoundingClientRect();
    const overflow = stack.querySelector(".main-overflow-btn")?.getBoundingClientRect();
    if (!avatar || !overflow) return null;
    return {
      avatarCenterX: avatar.left + avatar.width / 2,
      overflowCenterX: overflow.left + overflow.width / 2,
      verticalGap: overflow.top - avatar.bottom,
    };
  });

  expect(metrics).not.toBeNull();
  expect(Math.abs(metrics!.avatarCenterX - metrics!.overflowCenterX)).toBeLessThanOrEqual(0.5);
  expect(metrics!.verticalGap).toBeGreaterThanOrEqual(20);
}

test.describe("overview orbit centerline", () => {
  test("desktop overflow button shares the avatar centerline", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareOverview(page);
    await expectSharedCenterline(page);
  });

  test("tablet overflow button shares the avatar centerline", async ({ browser }: { browser: Browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1024, height: 900 },
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: 2,
      userAgent: devices["iPad Pro 11"].userAgent,
    });
    const page = await context.newPage();
    try {
      await prepareOverview(page);
      await expectSharedCenterline(page);
    } finally {
      await context.close();
    }
  });
});
