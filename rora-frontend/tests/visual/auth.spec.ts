import { expect, test } from "@playwright/test";
import {
  DESKTOP_VIEWPORTS,
  mockUnauthenticatedApi,
  snapshotName,
  waitForAppReady,
} from "./helpers";

test.describe("visual-auth", () => {
  for (const viewport of DESKTOP_VIEWPORTS) {
    test(`login-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockUnauthenticatedApi(page);

      await page.goto("/login");
      await waitForAppReady(page, ".auth-entry-card");

      await expect(page).toHaveScreenshot(snapshotName("auth-login", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });

    test(`register-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockUnauthenticatedApi(page);

      await page.goto("/register");
      await waitForAppReady(page, ".auth-entry-card");

      await expect(page).toHaveScreenshot(snapshotName("auth-register", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });

    test(`register-complete-empty-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockUnauthenticatedApi(page);

      await page.goto("/register/complete");
      await waitForAppReady(page, ".auth-entry-card");

      await expect(page).toHaveScreenshot(snapshotName("auth-register-complete-empty", viewport.width, viewport.height), {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});
