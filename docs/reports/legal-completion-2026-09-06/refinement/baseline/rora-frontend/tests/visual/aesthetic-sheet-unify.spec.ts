// Verification harness for the unified Aesthetic bottom-sheet (.av-sheet).
// Opens the composer visibility sheet (no server data required) and asserts the
// shared contract: portaled to the runtime root (escapes the .av-phone-content
// contain trap), full-cover scrim, bottom-anchored, full width, capped at
// ~85dvh, with a grip. Not a screenshot regression — pure geometry assertions.

import { test, expect } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

test("aesthetic verse: visibility sheet honors the unified bottom-sheet contract", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await page.goto("/verse/aesthetics/compose");
  await waitForAppReady(page, PHONE_ROOT);

  // Open the sheet.
  await page.locator('[data-role="visibility-toggle"]').click();
  const sheet = page.locator(".av-sheet");
  await expect(sheet).toBeVisible();

  const geo = await page.evaluate(() => {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const layer = document.querySelector(".av-sheet") as HTMLElement | null;
    const card = document.querySelector(".av-sheet__card") as HTMLElement | null;
    const scrim = document.querySelector(".av-sheet__backdrop") as HTMLElement | null;
    const grip = document.querySelector(".av-sheet__grip") as HTMLElement | null;
    if (!layer || !card || !scrim) return { ok: false };
    const cardR = card.getBoundingClientRect();
    const scrimR = scrim.getBoundingClientRect();
    // Portaled to the runtime root (direct-ish child), NOT trapped in content.
    const inContentPane = !!layer.closest(".av-phone-content");
    const underRuntime = !!layer.closest(".rora-verse-runtime");
    return {
      ok: true,
      vh,
      vw,
      inContentPane,
      underRuntime,
      cardBottom: cardR.bottom,
      cardWidth: cardR.width,
      cardHeight: cardR.height,
      scrimWidth: scrimR.width,
      scrimHeight: scrimR.height,
      hasGrip: !!grip,
    };
  });

  expect(geo.ok).toBe(true);
  // Not trapped by the contain:paint content pane; lives under the runtime root.
  expect(geo.inContentPane).toBe(false);
  expect(geo.underRuntime).toBe(true);
  // Anchored to the true bottom edge (within 1px).
  expect(Math.abs((geo.cardBottom as number) - (geo.vh as number))).toBeLessThanOrEqual(1);
  // Full width.
  expect(Math.abs((geo.cardWidth as number) - (geo.vw as number))).toBeLessThanOrEqual(1);
  // Capped at ~85dvh (allow a little slack for borders).
  expect(geo.cardHeight as number).toBeLessThanOrEqual((geo.vh as number) * 0.86);
  // Scrim covers the viewport.
  expect(geo.scrimWidth as number).toBeGreaterThanOrEqual((geo.vw as number) - 1);
  expect(geo.scrimHeight as number).toBeGreaterThanOrEqual((geo.vh as number) - 1);
  // Grip present (swipe-to-close affordance).
  expect(geo.hasGrip).toBe(true);

  // Scrim tap closes the sheet.
  await page.locator(".av-sheet__backdrop").click({ position: { x: 10, y: 10 } });
  await expect(sheet).toHaveCount(0);
});
