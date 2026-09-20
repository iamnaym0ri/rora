import { expect, test } from "@playwright/test";
import {
  mockAuthenticatedApi,
  waitForAppReady,
} from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => {
    const shell = document.querySelector(".main-shell-root");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      shellClientWidth: shell?.clientWidth || 0,
      shellScrollWidth: shell?.scrollWidth || 0,
    };
  });

  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.shellScrollWidth).toBeLessThanOrEqual(metrics.shellClientWidth + 1);
}

async function expectShellChrome(page) {
  await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
  await expect(page.locator(".main-mobile-topbar")).toBeVisible();
  await expect(page.locator(".main-mobile-dock")).toBeVisible();
  await expect(page.locator(".main-top-chrome")).toBeHidden();

  const cssVars = await page.locator(".main-shell-root").evaluate((node) => {
    const style = window.getComputedStyle(node);
    return {
      dockHeight: style.getPropertyValue("--mobile-dock-height").trim(),
      keyboardInset: style.getPropertyValue("--mobile-keyboard-inset").trim(),
      overlayZ: style.getPropertyValue("--mobile-overlay-z").trim(),
      safeBottom: style.getPropertyValue("--mobile-safe-bottom").trim(),
      safeTop: style.getPropertyValue("--mobile-safe-top").trim(),
      topbarHeight: style.getPropertyValue("--mobile-topbar-height").trim(),
    };
  });

  expect(cssVars.safeTop).not.toBe("");
  expect(cssVars.safeBottom).not.toBe("");
  expect(cssVars.topbarHeight).not.toBe("");
  expect(cssVars.dockHeight).not.toBe("");
  expect(cssVars.keyboardInset).not.toBe("");
  expect(cssVars.overlayZ).not.toBe("");
}

test.describe("mobile-shell-phase1", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`main-shell-phone-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });

      await page.goto("/main/verses");
      await waitForAppReady(page, ".main-shell-root");
      await expectShellChrome(page);
      await expectNoHorizontalOverflow(page);

      const topbarBox = await page.locator(".main-mobile-topbar").boundingBox();
      const stageBox = await page.locator(".main-shell-stage").boundingBox();
      const dockBox = await page.locator(".main-mobile-dock").boundingBox();
      expect(topbarBox).not.toBeNull();
      expect(stageBox).not.toBeNull();
      expect(dockBox).not.toBeNull();
      const stagePadding = await page.locator(".main-shell-stage").evaluate((node) => {
        const style = window.getComputedStyle(node);
        return {
          bottom: Number.parseFloat(style.paddingBottom || "0"),
          top: Number.parseFloat(style.paddingTop || "0"),
        };
      });
      expect(stagePadding.top).toBeGreaterThanOrEqual(topbarBox!.height - 5);
      expect(stagePadding.bottom).toBeGreaterThanOrEqual(dockBox!.height - 5);
      expect(dockBox!.y).toBeGreaterThan(stageBox!.y);
    });
  }

  test("phone overlay stack hosts search inbox and composer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");

    await page.getByRole("button", { name: "Open Search users" }).click();
    await expect(page.locator(".main-mobile-overlay-stack")).toHaveAttribute("data-open", "true");
    await expect(page.locator(".main-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-mobile-search-form input")).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.getComputedStyle(document.body).overflow)).toBe("hidden");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.locator(".main-mobile-overlay-stack")).toHaveAttribute("data-open", "false");

    await page.getByRole("button", { name: "Open inbox" }).click();
    await expect(page.locator(".main-inbox-overlay.is-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-mobile-overlay-stack")).toHaveAttribute("data-open", "true");
    await page.locator(".main-inbox-overlay.is-mobile-sheet").getByRole("button", { name: "Close inbox" }).click();
    await expect(page.locator(".main-inbox-overlay.is-mobile-sheet")).toHaveCount(0);

    await page.getByRole("button", { name: "Create on Main" }).click();
    await expect(page.locator(".main-composer-overlay.is-mobile-sheet")).toBeVisible();
    await expect(page.locator(".main-composer-shell.is-mobile-sheet")).toBeVisible();
    await page.getByRole("button", { name: "Close composer" }).click();
    await expect(page.locator(".main-composer-overlay.is-mobile-sheet")).toHaveCount(0);
  });

  test("phone marker is inactive at tablet width", async ({ page }) => {
    await page.setViewportSize({ width: 600, height: 960 });
    await mockAuthenticatedApi(page, { usePinnedWorkbenchFixture: true });

    await page.goto("/main/verses");
    await waitForAppReady(page, ".main-shell-root");

    await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "false");
    await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);
  });

  test("legal gate remains above phone shell layer", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockAuthenticatedApi(page);
    await page.route("**/rora/main/legal/consent-status", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          acceptedAll: false,
          requiredVersions: { terms: "current", privacy: "current" },
          acceptedTerms: { isCurrent: false, version: null, acceptedAt: null },
          acceptedPrivacy: { isCurrent: false, version: null, acceptedAt: null },
        }),
      });
    });

    await page.goto("/main/verses");
    await expect(page.locator(".legal-gate-overlay")).toBeVisible({ timeout: 120000 });
    await expect(page.locator(".main-shell-root")).toHaveCount(0);

    const zIndex = await page.locator(".legal-gate-overlay").evaluate((node) => {
      return Number(window.getComputedStyle(node).zIndex);
    });
    expect(zIndex).toBeGreaterThan(1000);
  });
});
