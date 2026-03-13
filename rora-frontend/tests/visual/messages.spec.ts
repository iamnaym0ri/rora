import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  mockAuthenticatedApi,
  snapshotName,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

test.describe("visual-messages", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`messages-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);

      await page.goto("/app");
      await waitForAppReady(page, ".main-shell-root");

      await page.getByRole("button", { name: "Messages" }).click();
      await expect(page.locator(".main-shell-watermark span")).toHaveText("Messages", { timeout: 20000 });
      await stabilizeForScreenshot(page);

      await expect(page).toHaveScreenshot(snapshotName("messages", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});
