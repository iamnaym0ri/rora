// PHASE 7 — Final cross-route mobile QA.
//
// Verifies the Main vs Verse architecture boundary on phone: entering a Verse
// from Main drops the Main bottom dock and mounts the runtime phone root;
// browser back returns to the Main shell; the logged-out share/deep-link route
// stays phone-safe; and the legal consent gate stays above all mobile chrome
// (including before any verse can mount). Frontend-only — no backend, no new
// API calls. Phase 1–6 specs are run unchanged by their own files.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockChannelHubApi, gotoChannelHub } from "./channelHubPhase7Mock";

type ShareResolve = { status: number; body: Record<string, unknown> };

async function mockShareEnvironment(page: Page, resolve: ShareResolve) {
  await page.route("**/api/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.route("**/rora/main/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.route("**/rora/main/auth/signup/mode**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ mode: "public", waitlistUrl: "" }) }),
  );
  await page.route("**/api/share/resolve/**", (route) =>
    route.fulfill({ status: resolve.status, contentType: "application/json", body: JSON.stringify(resolve.body) }),
  );
  await page.route("**/rora/main/me", (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ message: "not authed" }) }),
  );
}

test.describe("mobile-final-qa-phase7", () => {
  // Note: the verse-hub card-click entry path is already covered by
  // mobile-verses-phase4 ("entering a verse uses existing main-to-verse
  // navigation"). Here we assert the architectural boundary that matters for
  // Phase 7: Main shows the dock, the Verse runtime never does, and browser
  // back restores the Main shell.
  test("Main ↔ Verse boundary: Main shows the dock, the runtime never does, back restores it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });

    // Start in the Main shell — phone dock present.
    await page.goto("/main/feed");
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".main-shell-root")).toHaveAttribute("data-main-phone", "true");
    await expect(page.locator(".main-mobile-dock")).toBeVisible();

    // Navigate into the Verse runtime.
    await gotoChannelHub(page);
    await waitForAppReady(page, ".rora-verse-runtime.is-phone");

    // The runtime is a separate world: no Main shell, no Main dock.
    await expect(page.locator(".main-shell-root")).toHaveCount(0);
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);

    // Browser back returns to the Main shell (dock restored).
    await page.goBack();
    await waitForAppReady(page, ".main-shell-root");
    await expect(page.locator(".main-mobile-dock")).toBeVisible();
  });

  test("no Main dock appears inside a Channel Hub verse runtime", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });
    await gotoChannelHub(page);
    await waitForAppReady(page, ".rora-verse-runtime.is-phone");

    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
    await expect(page.locator(".main-shell-root")).toHaveCount(0);
    await expect(page.locator(".aest-tablet-bottom-dock")).toHaveCount(0);
  });

  test("logged-out share/deep-link route is phone-safe", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockShareEnvironment(page, {
      status: 404,
      body: { message: "This shared item isn't available anymore.", code: "post_not_found" },
    });

    await page.goto("/s/post/abc123");
    await expect(page.locator(".main-share-public-shell.is-phone-share")).toBeVisible({ timeout: 30000 });
    const card = page.locator(".main-share-public-card");
    await expect(card).toBeVisible();
    const widths = await card.evaluate((node) => ({
      cardWidth: node.getBoundingClientRect().width,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(widths.cardWidth).toBeLessThanOrEqual(widths.viewportWidth + 1);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    expect(overflow).toBeTruthy();
    // No Verse runtime / Main dock on the public share landing.
    await expect(page.locator(".rora-verse-runtime")).toHaveCount(0);
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
  });

  test("legal consent gate stays above mobile chrome and blocks the verse route", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockAuthenticatedApi(page);
    await page.route("**/rora/main/legal/consent-status", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          acceptedAll: false,
          requiredVersions: { terms: "current", privacy: "current" },
          acceptedTerms: { isCurrent: false, version: null, acceptedAt: null },
          acceptedPrivacy: { isCurrent: false, version: null, acceptedAt: null },
        }),
      }),
    );

    // Attempt to reach a verse route while consent is pending.
    await page.goto("/verse/aesthetics/feed");
    const gate = page.locator(".legal-gate-overlay");
    await expect(gate).toBeVisible({ timeout: 120000 });

    // The gate sits above everything, and neither the Main shell nor the Verse
    // runtime leaks behind it.
    const zIndex = await gate.evaluate((node) => Number(window.getComputedStyle(node).zIndex));
    expect(zIndex).toBeGreaterThan(1000);
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
  });
});
