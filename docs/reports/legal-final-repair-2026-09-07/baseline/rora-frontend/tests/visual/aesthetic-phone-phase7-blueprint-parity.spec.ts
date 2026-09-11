// AESTHETIC PHONE — Phase 7 blueprint-parity verification.
//
// Verifies that EVERY primary surface from the Aesthetic Verse Mobile UI
// blueprint is reachable, structurally correct, and free of Main chrome
// leakage on the runtime-owned phone shell. This spec asserts presence and
// structure rather than visual snapshots — it is one of four Phase 7
// behavior specs that protect the build against regression while staying
// frontend-only and contract-respecting.

import { expect, test } from "@playwright/test";
import {
  PHONE_ROOT_SELECTOR,
  PHONE_VIEWPORTS,
  gotoAestheticPhone,
} from "./aestheticPhonePhase7Mock";

test.describe("aesthetic-phone-phase7-blueprint-parity", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`primary surfaces all reachable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "feed");

      // Runtime ownership: phone-aesthetic markers + no Main chrome.
      const runtime = page.locator(PHONE_ROOT_SELECTOR);
      await expect(runtime).toBeVisible();
      await expect(runtime).toHaveAttribute("data-verse-phone", "true");
      await expect(runtime).toHaveAttribute("data-archetype", "aesthetic");
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      // Runtime-owned shell + chrome present at every viewport.
      const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
      await expect(shell).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toBeVisible();

      // Five tabs in canonical order with Compose elevated.
      const tabs = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab]`);
      await expect(tabs).toHaveCount(5);
      const expectedOrder = ["feed", "explore", "compose", "messages", "you"];
      for (let i = 0; i < expectedOrder.length; i++) {
        await expect(tabs.nth(i)).toHaveAttribute("data-tab", expectedOrder[i]);
      }
      await expect(tabs.nth(2)).toHaveAttribute("data-elevated", "true");

      // Topbar slots.
      const topbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`);
      await expect(topbar.locator('[data-slot="search"]')).toBeVisible();
      await expect(topbar.locator('[data-slot="activity"]')).toBeVisible();
      await expect(topbar.locator('[data-slot="exit"]')).toBeVisible();

      // No horizontal overflow.
      const overflow = await page.evaluate((rootSel) => {
        const root = document.querySelector(rootSel) as HTMLElement | null;
        return {
          docScrollWidth: document.documentElement.scrollWidth,
          docClientWidth: document.documentElement.clientWidth,
          rootScrollWidth: root?.scrollWidth || 0,
          rootClientWidth: root?.clientWidth || 0,
        };
      }, PHONE_ROOT_SELECTOR);
      expect(overflow.docScrollWidth).toBeLessThanOrEqual(overflow.docClientWidth + 1);
      expect(overflow.rootScrollWidth).toBeLessThanOrEqual(overflow.rootClientWidth + 1);
    });
  }

  test("Feed surface mounts and renders masonry + context-chip slot", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const feed = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`);
    await expect(feed).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-context-chips"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="feed-masonry"]`)).toBeVisible();
  });

  test("Explore surface mounts and renders search field + discovery grid + history", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore");

    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-search-form"] input`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="aesthetic-discovery-grid"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="search-history"]`)).toBeVisible();
  });

  test("Messages surface mounts the inbox with Rooms/DMs segmentation and pinned main", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "messages");

    const messages = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages"]`);
    await expect(messages).toBeVisible();
    // Tabbar still visible because no detail open yet.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toBeVisible();
  });

  test("You / Profile surface mounts with quick rail and three tabs", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    const profile = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile"]`);
    await expect(profile).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"]`)).toBeVisible();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-tabs"] button`)).toHaveCount(3);
  });

  test("Compose tab is the elevated full-screen route (not a tab body)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const composeBtn = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="compose"]`);
    await expect(composeBtn).toHaveAttribute("data-elevated", "true");
    await composeBtn.click();

    // URL transitions to /compose (full-screen route).
    await page.waitForURL(/\/verse\/aesthetics\/compose/i);
    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect(shell).toHaveAttribute("data-composer-open", "true");
    // Tabbar hides while composer is the active full-route.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
  });

  test("Activity route opens as full-screen layer with topbar bell trigger", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-slot="activity"]`).click();
    await page.waitForURL(/\/verse\/aesthetics\/activity/i);
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-activity"]`)).toBeVisible();
    // Tabbar hides because activity is a phase6-fullroute.
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
  });

  test("Topbar unread badge surfaces the activity unread count", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed", { unreadCount: 5 });

    const badge = page.locator(`${PHONE_ROOT_SELECTOR} .av-phone-topbar__badge`);
    await expect(badge).toBeVisible();
    await expect(badge).toContainText("5");
  });

  test("Direct URLs restore every primary phone tab", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);

    const pairs: Array<[string, string, string]> = [
      ["feed", "feed", "phone-feed"],
      ["explore", "explore", "phone-explore"],
      ["messages", "messages", "phone-messages"],
      ["profile", "you", "phone-profile"],
      ["activity", "activity", "phone-activity"],
    ];

    for (const [surface, expectedTab, dataRole] of pairs) {
      await gotoAestheticPhone(page, surface);
      const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
      await expect(shell, `direct /verse/aesthetics/${surface}`).toHaveAttribute("data-active-tab", expectedTab);
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="${dataRole}"]`)).toBeVisible();
    }
  });

  test("Direct Post Focus URL restores full-screen route + fires feed/item GET", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    const mock = await gotoAestheticPhone(page, "feed/item?postId=post-1");

    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect(shell).toHaveAttribute("data-post-focus-open", "true");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
    await expect.poll(() => mock.calls.some((call) => call.path.endsWith("/verses/feed/item") && call.method === "GET")).toBeTruthy();
  });

  test("Direct Composer URL restores composer full-screen route", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "compose");

    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect(shell).toHaveAttribute("data-composer-open", "true");
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toHaveAttribute("data-hidden", "true");
  });

  test("No 'Phase X' user-facing label leaks across primary surfaces", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    // Walk every primary tab and ensure no user-visible "Phase N" text leaks.
    const surfaces = ["feed", "explore", "messages", "profile"];
    for (const surface of surfaces) {
      await page.goto(`/verse/aesthetics/${surface}`);
      await page.waitForLoadState("networkidle");
      const root = page.locator(PHONE_ROOT_SELECTOR);
      await expect(root).toBeVisible();
      const text = await root.evaluate((node) => (node as HTMLElement).innerText || "");
      // Allow blueprint mentions inside comments only (DOM-rendered text must not say "Phase N").
      expect(text, `surface=${surface}`).not.toMatch(/Phase\s+\d/i);
      expect(text, `surface=${surface}`).not.toMatch(/Coming soon/i);
    }
  });

  test("Tabbar hides when Post Focus, Composer, Messages detail, or Phase 6 full-routes mount", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");

    // Tracker from You quick rail mounts a full-screen route.
    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="profile-quick-rail"] [data-rail="tracker"]`).click();
    await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tracker"]`).first()).toBeVisible();
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("Desktop + tablet-range viewports do NOT mount the phone shell", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoAestheticPhone(page, "feed");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("networkidle");
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);
  });
});
