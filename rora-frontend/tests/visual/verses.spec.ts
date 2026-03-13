import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  expectBackdropBlur,
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

test.describe("visual-verses", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`verses-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");

      await page.getByRole("button", { name: "Verse Hub" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Verse Hub", { timeout: 20000 });
      await expectBackdropBlur(page, [".main-verse-recommendation-column", ".main-hero-description-overlay", ".main-top-left"]);
      await stabilizeForScreenshot(page);

      await expect(page).toHaveScreenshot(snapshotName("verses", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});
