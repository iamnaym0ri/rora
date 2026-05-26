// PHASE 7 — Verse Runtime mobile root spec.
//
// Proves the generic runtime phone marker exists, is runtime-owned (not
// Main's shell), never renders the Main bottom dock, restores from a direct
// URL, and has no horizontal overflow at phone widths. API traffic is mocked
// at the route layer (matches the rest of tests/visual/). Frontend-only — no
// backend, no new API calls.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { VERSE_FIXTURE, mockChannelHubApi, gotoChannelHub } from "./channelHubPhase7Mock";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => {
    const runtime = document.querySelector(".rora-verse-runtime");
    const surface = document.querySelector(".verse-surface");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      runtimeScrollWidth: (runtime as HTMLElement)?.scrollWidth || 0,
      surfaceClientWidth: (surface as HTMLElement)?.clientWidth || 0,
      surfaceScrollWidth: (surface as HTMLElement)?.scrollWidth || 0,
    };
  });
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.surfaceScrollWidth).toBeLessThanOrEqual(metrics.surfaceClientWidth + 1);
}

test.describe("mobile-verse-runtime-phase7", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`runtime-phone-root-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAuthenticatedApi(page);
      await mockChannelHubApi(page, { role: "owner" });
      await gotoChannelHub(page);
      await waitForAppReady(page, ".rora-verse-runtime.is-phone");

      // 1 + 2. Runtime phone root marker active and runtime-owned.
      const runtime = page.locator(".rora-verse-runtime.is-phone");
      await expect(runtime).toHaveAttribute("data-verse-phone", "true");

      // 3. The Main shell + bottom dock must NOT exist inside the Verse runtime.
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);

      // 5. Runtime identity strip (recipe-owned topbar) renders, not a Main topbar.
      await expect(page.locator('[data-role="topbar"]').first()).toBeVisible();
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      // 4. No horizontal overflow.
      await expectNoHorizontalOverflow(page);
    });
  }

  test("direct URL opens + restores runtime state (active channel)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });

    // Direct deep-link to the messages surface — no prior Main navigation.
    await gotoChannelHub(page);
    await waitForAppReady(page, ".rora-verse-runtime.is-phone");

    // Runtime resolved the verse + recipe and auto-restored an active channel
    // from the payload (not from a Main nav stack). On phone the channel rail
    // is collapsed into the drawer, so the active row is present in the DOM
    // (marked active) rather than visible; the conversation surface for that
    // channel is what the user sees.
    expect(page.url()).toContain(`/verse/${VERSE_FIXTURE.slug}/messages`);
    const activeRow = page.locator('[data-role="channel-row"][data-active="true"], .v-channel-list-row.is-active').first();
    await expect(activeRow).toBeAttached();
    await expect(page.locator(".v-chat").first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("verse root redirects to default surface on phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });

    // Land on the verse root — the recipe defaultSurface is `messages`.
    await page.goto(`/verse/${VERSE_FIXTURE.slug}`);
    await page.waitForSelector('[data-region-policy="four_region_chat"]', { timeout: 30000 });
    await waitForAppReady(page, ".rora-verse-runtime.is-phone");

    expect(page.url(), "root must redirect to the recipe default surface").toContain("/messages");
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
  });

  test("loading / entering screen is phone-safe and runtime-owned", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner" });

    // Hold the enter response so the loading screen is observable.
    let release: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/verses/enter/**", async (route) => {
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: VERSE_FIXTURE,
          manifest: VERSE_FIXTURE.manifest,
          subAcc: { id: 9001, versetype: "self_verse", username: "visual_user", membership: { role: "owner" }, profiledata: { username: "visual_user", name: "Visual User" } },
        }),
      });
    });

    await page.goto(`/verse/${VERSE_FIXTURE.slug}/messages`);

    // Loading screen mounts inside the runtime phone root (not the Main shell).
    const loading = page.locator(".rora-verse-runtime.is-phone .verse-nav-loading-screen");
    await expect(loading).toBeVisible();
    await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    expect(overflow).toBeTruthy();

    if (release) (release as () => void)();
    await page.waitForSelector('[data-region-policy="four_region_chat"]', { timeout: 30000 });
  });
});
