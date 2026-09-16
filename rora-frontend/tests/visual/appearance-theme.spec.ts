// Appearance theme — visual capture in both modes.
//
// The static gates (test:theme-contrast, test:theme-dark-parity) prove the
// numbers and prove dark did not move. They cannot see what a browser actually
// composites: a gradient built from two tokens, an image with a dark background
// baked into the asset, an iframe or a third-party embed that never heard of
// the theme. This renders the real shell in both modes so those are visible.

import { expect, test } from "@playwright/test";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const MODES = ["dark", "light"] as const;

/** Picks the theme the way the app does, before the first paint of the route. */
async function useTheme(page: import("@playwright/test").Page, mode: string) {
  await page.addInitScript((value) => {
    try { window.localStorage.setItem("rora.theme", value); } catch { /* ignore */ }
  }, mode);
}

const SURFACES = [
  { name: "verse-hub", path: "/main/verses", ready: ".main-shell-root" },
  { name: "feed", path: "/main/feed", ready: ".main-shell-root" },
  { name: "settings", path: "/settings", ready: ".main-settings-rail, .main-settings-card" },
];

for (const mode of MODES) {
  for (const surface of SURFACES) {
    test(`appearance-${surface.name}-${mode}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await useTheme(page, mode);
      await mockAuthenticatedApi(page);

      await page.goto(surface.path);
      await waitForAppReady(page, surface.ready);
      await stabilizeForScreenshot(page);

      // The controller must have resolved the stored choice onto the root.
      await expect(page.locator("html")).toHaveAttribute("data-rora-theme", mode);

      await page.screenshot({
        path: `test-results/appearance/${surface.name}-${mode}.png`,
        fullPage: false,
        animations: "disabled",
      });
    });
  }
}

test("switching theme at runtime repaints without a reload", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await useTheme(page, "dark");
  await mockAuthenticatedApi(page);

  await page.goto("/main/verses");
  await waitForAppReady(page, ".main-shell-root");
  await stabilizeForScreenshot(page);

  const bodyBg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const before = await bodyBg();

  await page.evaluate(() => window.__roraTheme.light());
  await expect(page.locator("html")).toHaveAttribute("data-rora-theme", "light");
  await stabilizeForScreenshot(page);

  const after = await bodyBg();
  expect(after).not.toBe(before);

  // color-scheme has to follow, or native scrollbars and form controls stay
  // dark inside a light interface.
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  expect(scheme).toBe("light");

  await page.screenshot({
    path: "test-results/appearance/runtime-switch-light.png",
    animations: "disabled",
  });
});
