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

  test("register ignores stale waitlist availability stored by an older build", async ({ page }) => {
    await page.setViewportSize(DESKTOP_VIEWPORTS[0]);
    let signupModeRequests = 0;

    await page.addInitScript(() => {
      window.sessionStorage.setItem(
        "rora:auth:signup-availability:v1",
        JSON.stringify({ mode: "waitlist_only", waitlistUrl: "https://stale.example/waitlist" }),
      );
    });

    await page.route("**/rora/main/auth/signup/mode**", async (route) => {
      signupModeRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "cache-control": "no-store" },
        body: JSON.stringify({ mode: "public", waitlistUrl: "https://landing.rorasocial.com" }),
      });
    });

    await page.route("**/rora/main/me", async (route) => {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ message: "not authed" }),
      });
    });

    await page.goto("/register");
    await waitForAppReady(page, ".auth-entry-card");

    await expect(page.getByRole("dialog", { name: "New signups are temporarily closed" })).toHaveCount(0);
    expect(signupModeRequests).toBeGreaterThan(0);
  });
});
