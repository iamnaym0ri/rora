import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

test.describe("visual-profile", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`profile-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");

      await page.getByRole("button", { name: "Profile", exact: true }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Profile", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-profile-activity-card", ".main-top-left"]);
      await stabilizeForScreenshot(page);

      await expect(page).toHaveScreenshot(snapshotName("profile", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});
