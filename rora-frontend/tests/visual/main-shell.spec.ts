import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

test.describe("visual-main-shell", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`main-shell-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");
      await expectBackdropBlur(page, ".main-top-left");
      await expectBackdropBlur(page, ".main-bottom-dock-inner");

      await expect(page).toHaveScreenshot(snapshotName("main-shell", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });

      await page.getByRole("button", { name: "Verse settings" }).click();
      await expectBackdropBlur(page, ".main-verse-settings-drawer");
    });
  }
});

test("verse settings keeps controls fixed, scrolls only the verse list, and closes from the backdrop", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  const joined = Array.from({ length: 12 }, (_, index) => ({
    verseType: index === 0 ? "aesthetics" : `test-verse-${index + 1}`,
    title: index === 0 ? "Aesthetics Verse" : `Test Verse ${index + 1}`,
    isPredefined: true,
  }));
  await page.route("**/rora/main/verses/joined-list**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        joined,
        defaultVerse: "aesthetics",
        pinned: ["aesthetics", "test-verse-2"],
        favourites: ["aesthetics"],
      }),
    });
  });

  await page.goto("/app");
  await waitForAppReady(page, ".main-shell-root");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "Verse Settings", exact: true }).click();

  const backdrop = page.locator(".main-verse-settings-overlay-backdrop");
  const drawer = page.locator(".main-verse-settings-drawer");
  const content = page.locator(".main-verse-settings-list");
  const verseList = page.locator(".main-verse-settings-scroll-list");
  const defaultControl = page.locator(".main-verse-settings-default-row");
  const pinnedControl = page.locator(".main-verse-settings-pinned-row");

  await expect(backdrop).toBeVisible();
  await expect(drawer).toBeVisible();
  await expect(defaultControl).toBeVisible();
  await expect(pinnedControl).toBeVisible();
  await expect(verseList).toHaveCSS("overflow-y", "auto");
  await expect(content).toHaveCSS("overflow-y", "hidden");
  await expect(drawer).toHaveCSS("overflow-y", "hidden");

  const defaultTopBefore = (await defaultControl.boundingBox())?.y;
  const pinnedTopBefore = (await pinnedControl.boundingBox())?.y;
  const scrollMetrics = await verseList.evaluate((node) => {
    node.scrollTop = 240;
    return {
      clientHeight: node.clientHeight,
      scrollHeight: node.scrollHeight,
      scrollTop: node.scrollTop,
    };
  });
  expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight);
  expect(scrollMetrics.scrollTop).toBeGreaterThan(0);
  expect((await defaultControl.boundingBox())?.y).toBe(defaultTopBefore);
  expect((await pinnedControl.boundingBox())?.y).toBe(pinnedTopBefore);

  await backdrop.click({ position: { x: 10, y: 10 } });
  await expect(drawer).toHaveCount(0);
});
