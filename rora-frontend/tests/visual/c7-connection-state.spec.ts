import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

for (const scenario of [
  { name: "offline", online: false, status: 0, title: "No internet connection" },
  { name: "server", online: true, status: 503, title: "Rora is temporarily unavailable" },
  { name: "unknown transport", online: true, status: 0, title: "Can’t connect to Rora" },
  { name: "rate limit", online: true, status: 429, title: "Please try again shortly" },
]) {
  test(`${scenario.name}: clear copy, retry-only and recovery`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 660 });
    await mockAuthenticatedApi(page);
    await page.addInitScript(online => {
      Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });
    }, scenario.online);
    await page.route("**/rora/main/me", route => scenario.status
      ? route.fulfill({ status: scenario.status, contentType: "application/json", body: "{}" })
      : route.abort("failed"));
    await page.goto("/main/feed");
    const screen = page.locator("[data-account-status=backend_unavailable]");
    await expect(screen.getByRole("heading", { name: scenario.title, exact: true })).toBeVisible();
    await expect(screen.getByRole("button")).toHaveCount(1);
    await expect(screen.getByRole("link")).toHaveCount(0);
    await expect(screen.locator(".legal-gate-background")).toBeAttached();
    await expect(screen.locator(".rora-connection-state-icon")).toBeVisible();
    if (!scenario.online) {
      await page.evaluate(() => {
        Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
        window.dispatchEvent(new Event("online"));
      });
      await expect(screen.getByRole("heading", { name: "Can’t connect to Rora", exact: true })).toBeVisible();
    }
    await page.unroute("**/rora/main/me");
    await screen.getByRole("button", { name: "Retry", exact: true }).click();
    await waitForAppReady(page, ".main-shell-root");
    await expect(page).not.toHaveURL(/login/);
  });
}
