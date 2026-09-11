// PHASE 7 — Channel Hub mobile spec.
//
// Proves the Channel Hub conversation is full-bleed on phone, the rooms /
// channels drawer + account sheet open and close, the composer is reachable
// and keyboard-safe (lifts above an injected keyboard inset), restricted
// states are phone-safe, and there is no horizontal overflow. Reuses the real
// channel-hub.fixture.json. Frontend-only — no backend, no new API calls.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";
import { mockChannelHubApi, gotoChannelHub } from "./channelHubPhase7Mock";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

async function expectNoHorizontalOverflow(page: Page) {
  const m = await page.evaluate(() => {
    const surface = document.querySelector(".verse-surface");
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      surfaceClientWidth: (surface as HTMLElement)?.clientWidth || 0,
      surfaceScrollWidth: (surface as HTMLElement)?.scrollWidth || 0,
    };
  });
  expect(m.docScrollWidth).toBeLessThanOrEqual(m.docClientWidth + 1);
  expect(m.surfaceScrollWidth).toBeLessThanOrEqual(m.surfaceClientWidth + 1);
}

async function preparePhoneHub(page: Page, viewport: { width: number; height: number }, role: "owner" | "member" = "owner") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockChannelHubApi(page, { role });
  await gotoChannelHub(page);
  await waitForAppReady(page, ".rora-verse-runtime.is-phone");
}

test.describe("mobile-channel-hub-phase7", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`conversation-fullwidth-${viewport.width}x${viewport.height}`, async ({ page }) => {
      await preparePhoneHub(page, viewport);

      // 1. Conversation is full-bleed: a single center column ≈ viewport width.
      const center = page.locator('.verse-surface[data-region-policy="four_region_chat"] .region-center').first();
      await expect(center).toBeVisible();
      const widths = await center.evaluate((node) => ({
        width: node.getBoundingClientRect().width,
        viewportWidth: document.documentElement.clientWidth,
      }));
      expect(widths.width).toBeLessThanOrEqual(widths.viewportWidth + 1);
      expect(widths.width).toBeGreaterThanOrEqual(widths.viewportWidth - 2);

      // Desktop multi-column rails are collapsed on phone.
      await expect(page.locator('.verse-surface[data-region-policy="four_region_chat"] .region-rail')).toBeHidden();
      await expect(page.locator('.verse-surface[data-region-policy="four_region_chat"] .region-right')).toBeHidden();

      // 5. Composer visible (owner can post in the auto-selected channel).
      await expect(page.locator(".v-chat-compose input:not([type='file'])").first()).toBeVisible();

      // No Main dock; no horizontal overflow.
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });
  }

  test("rooms/channels drawer opens, shows rooms + channels, and closes", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 });

    const drawerBtn = page.locator(".v-verse-strip-drawer-btn").first();
    await expect(drawerBtn, "phone strip must expose a drawer toggle").toBeVisible();
    await drawerBtn.click();

    const drawer = page.locator('[data-role="verse-drawer"]').first();
    await expect(drawer).toBeVisible();
    expect(await drawer.locator('[data-role="drawer-room"]').count()).toBeGreaterThan(0);
    expect(await drawer.locator('[data-role="drawer-channel"]').count()).toBeGreaterThan(0);

    // Drawer renders as a bottom sheet (pinned near the bottom edge).
    const panel = page.locator(".v-overlay-panel:has(.v-drawer)").first();
    const sheetMetrics = await panel.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { bottom: rect.bottom, width: rect.width, vh: window.innerHeight, vw: document.documentElement.clientWidth };
    });
    expect(sheetMetrics.bottom).toBeLessThanOrEqual(sheetMetrics.vh + 1);
    expect(sheetMetrics.width).toBeLessThanOrEqual(sheetMetrics.vw + 1);
    await expectNoHorizontalOverflow(page);

    // Close via the drawer's own close control.
    await drawer.locator(".v-drawer-close").first().click();
    await expect(page.locator('[data-role="verse-drawer"]')).toHaveCount(0);
  });

  test("active channel marker is visible", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 });
    // The channel list lives in the drawer on phone — open it to read the marker.
    // Scope to the OVERLAY drawer (a second, region-hosted drawer also exists
    // in the DOM), then assert the active room + channel markers within it.
    await page.locator(".v-verse-strip-drawer-btn").first().click();
    const drawer = page.locator('.v-overlay-panel [data-role="verse-drawer"]').first();
    await expect(drawer).toBeVisible();
    await expect(drawer.locator(".v-drawer-room.is-active").first()).toBeVisible();
    await expect(drawer.locator(".v-drawer-channel.is-active").first()).toBeVisible();
  });

  test("composer is keyboard-safe (lifts above an injected keyboard inset)", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 });

    const composer = page.locator(".v-chat-compose").first();
    await expect(composer).toBeVisible();

    // iOS zoom-on-focus guard.
    const fontSize = await composer.locator("input:not([type='file'])").first().evaluate((n) => getComputedStyle(n).fontSize);
    expect(parseFloat(fontSize)).toBeGreaterThanOrEqual(16);

    const beforeBottom = await composer.evaluate((n) => n.getBoundingClientRect().bottom);

    // Simulate the OS keyboard by publishing the keyboard inset the runtime
    // hook would set from visualViewport. The keyboard-safe CSS shrinks the
    // chat-hub layout by that inset, lifting the composer.
    await page.evaluate(() => {
      const root = document.querySelector(".rora-verse-runtime.is-phone") as HTMLElement | null;
      root?.style.setProperty("--mobile-keyboard-inset", "300px");
    });
    await page.waitForTimeout(50);

    const afterBottom = await composer.evaluate((n) => n.getBoundingClientRect().bottom);
    expect(afterBottom, "composer must lift when the keyboard inset grows").toBeLessThan(beforeBottom - 100);

    await page.evaluate(() => {
      const root = document.querySelector(".rora-verse-runtime.is-phone") as HTMLElement | null;
      root?.style.removeProperty("--mobile-keyboard-inset");
    });
  });

  test("account / subaccount switcher opens as a bottom sheet and closes", async ({ page }) => {
    await preparePhoneHub(page, { width: 390, height: 844 });

    const accountChip = page.locator(".v-verse-strip-account").first();
    await expect(accountChip).toBeVisible();
    await accountChip.click();

    const sheet = page.locator(".v-overlay-panel.v-overlay-ch-account").first();
    await expect(sheet).toBeVisible();
    const metrics = await sheet.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return { bottom: rect.bottom, width: rect.width, vh: window.innerHeight, vw: document.documentElement.clientWidth };
    });
    // Pinned to the bottom edge, full-width.
    expect(Math.abs(metrics.bottom - metrics.vh)).toBeLessThanOrEqual(2);
    expect(metrics.width).toBeLessThanOrEqual(metrics.vw + 1);
    await expectNoHorizontalOverflow(page);

    // Close via backdrop tap.
    await page.locator(".v-overlay-backdrop").first().click({ position: { x: 5, y: 5 } });
    await expect(page.locator(".v-overlay-panel.v-overlay-ch-account")).toHaveCount(0);
  });

  test("non-owner restricted state is phone-safe (owner-only channel)", async ({ page }) => {
    await preparePhoneHub(page, { width: 360, height: 740 }, "member");

    // The auto-selected first channel (#start-here) is owner-only → a member
    // sees a restricted composer strip, not a writable composer.
    const restricted = page.locator('[data-role="restricted-composer"]').first();
    await expect(restricted).toBeVisible();
    const reason = await restricted.locator('[data-role="restricted-reason"]').textContent().catch(() => "");
    expect((reason || "").trim().length).toBeGreaterThan(0);

    // No writable composer for the restricted channel; no overflow.
    expect(await page.locator(".v-chat-compose input:not([type='file'])").count()).toBe(0);
    await expectNoHorizontalOverflow(page);
  });

  test("empty channel state is phone-safe", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockAuthenticatedApi(page);
    await mockChannelHubApi(page, { role: "owner", emptyMessages: true });
    await gotoChannelHub(page);
    await waitForAppReady(page, ".rora-verse-runtime.is-phone");

    const emptyStage = page.locator('[data-role="channelStage"][data-state="empty"]').first();
    await expect(emptyStage).toBeVisible();
    await expect(emptyStage.locator('[data-role="empty-primary-action"]').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
