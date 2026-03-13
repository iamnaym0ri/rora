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
