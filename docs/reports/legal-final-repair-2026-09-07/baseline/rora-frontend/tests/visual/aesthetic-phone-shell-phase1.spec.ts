// AESTHETIC PHONE — Phase 1 visual coverage (parking3.md §TEST REQUIREMENTS).
// Scope is the shell/nav foundation ONLY: the runtime-owned phone shell,
// topbar slots, five-tab bottom tab bar, direct URL skeleton, runtime
// ownership (no Main chrome leak), CSS root scope, safe-area, keyboard
// inset, and a desktop/tablet regression smoke.
//
// Phase 1 does NOT exercise Feed / Explore / Compose / Messages / Profile /
// Boards / Activity / Tracker / Settings content — those land in later
// phases. Placeholder tab bodies are intentional here.

import { expect, test, Page } from "@playwright/test";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const PHONE_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];

const PHONE_ROOT_SELECTOR =
  '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';

async function gotoAestheticPhone(page: Page, surface: string = "feed") {
  await mockAuthenticatedApi(page);
  await page.goto(`/verse/aesthetics/${surface}`);
  await waitForAppReady(page, PHONE_ROOT_SELECTOR);
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate((rootSel) => {
    const root = document.querySelector(rootSel) as HTMLElement | null;
    return {
      docClientWidth: document.documentElement.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      rootScrollWidth: root?.scrollWidth || 0,
      rootClientWidth: root?.clientWidth || 0,
    };
  }, PHONE_ROOT_SELECTOR);
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth + 1);
}

test.describe("aesthetic-phone-shell-phase1", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`shell renders runtime-owned at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoAestheticPhone(page, "feed");

      // 1. Aesthetic phone shell mounts inside the runtime.
      const runtime = page.locator(PHONE_ROOT_SELECTOR);
      await expect(runtime).toBeVisible();
      await expect(runtime).toHaveAttribute("data-verse-phone", "true");
      await expect(runtime).toHaveAttribute("data-archetype", "aesthetic");

      // 2. Runtime-owned shell, topbar, and tab bar exist inside the runtime.
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`)).toBeVisible();
      await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`)).toBeVisible();

      // 3 + 4. No Main chrome / dock leak inside the Aesthetic runtime.
      await expect(page.locator(".main-shell-root")).toHaveCount(0);
      await expect(page.locator(".main-mobile-dock")).toHaveCount(0);
      await expect(page.locator(".main-mobile-topbar")).toHaveCount(0);

      // 10. No horizontal overflow.
      await expectNoHorizontalOverflow(page);
    });
  }

  test("five tabs render with the canonical order", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tabs = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab]`);
    await expect(tabs).toHaveCount(5);
    const expectedOrder = ["feed", "explore", "compose", "messages", "you"];
    for (let i = 0; i < expectedOrder.length; i++) {
      await expect(tabs.nth(i)).toHaveAttribute("data-tab", expectedOrder[i]);
    }

    // Compose is the elevated center action.
    await expect(tabs.nth(2)).toHaveAttribute("data-elevated", "true");
  });

  test("topbar exposes runtime-owned search, activity, and exit slots", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const topbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="topbar"]`);
    await expect(topbar.locator('[data-slot="search"]')).toBeVisible();
    await expect(topbar.locator('[data-slot="activity"]')).toBeVisible();
    await expect(topbar.locator('[data-slot="exit"]')).toBeVisible();
  });

  test("tab switches update phone tab state without stacking routes", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
    await expect(shell).toHaveAttribute("data-active-tab", "feed");

    const initialHistoryLength = await page.evaluate(() => window.history.length);

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="explore"]`).click();
    await expect(shell).toHaveAttribute("data-active-tab", "explore");
    expect(page.url()).toContain("/verse/aesthetics/explore");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="messages"]`).click();
    await expect(shell).toHaveAttribute("data-active-tab", "messages");
    expect(page.url()).toContain("/verse/aesthetics/messages");

    await page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"] [data-tab="you"]`).click();
    await expect(shell).toHaveAttribute("data-active-tab", "you");
    expect(page.url()).toContain("/verse/aesthetics/profile");

    const finalHistoryLength = await page.evaluate(() => window.history.length);
    // `replace: true` is the blueprint contract — tab switches MUST NOT stack.
    expect(finalHistoryLength).toBe(initialHistoryLength);
  });

  test("direct URL skeleton restores each tab surface", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);

    const tabUrlPairs: Array<[string, string]> = [
      ["feed", "feed"],
      ["explore", "explore"],
      ["messages", "messages"],
      ["profile", "you"],
    ];

    for (const [surface, expectedTab] of tabUrlPairs) {
      await mockAuthenticatedApi(page);
      await page.goto(`/verse/aesthetics/${surface}`);
      await waitForAppReady(page, PHONE_ROOT_SELECTOR);
      const shell = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-shell"]`);
      await expect(shell, `direct link /verse/aesthetics/${surface} → tab ${expectedTab}`).toHaveAttribute("data-active-tab", expectedTab);
      if (expectedTab === "feed") {
        await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-feed"]`)).toBeVisible();
      } else if (expectedTab === "explore") {
        await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-explore"]`)).toBeVisible();
      } else if (expectedTab === "messages") {
        // Phase 5 replaced the messages placeholder with the real
        // Aesthetic phone Messages surface. The Phase 1 contract is
        // still that the messages route renders SOMETHING inside the
        // shell — we just no longer expect the placeholder marker.
        await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-messages"]`)).toBeVisible();
      } else if (expectedTab === "you") {
        // Phase 6 replaced the You placeholder with the real Aesthetic
        // phone profile surface.
        await expect(page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-profile"]`)).toBeVisible();
      } else {
        const body = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="phone-tab-body"]`);
        await expect(body).toHaveAttribute("data-tab", expectedTab);
      }
    }
  });

  test("phone CSS is scoped to runtime root with safe-area + tabbar geometry", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tokens = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return null;
      const style = window.getComputedStyle(root);
      return {
        topbarH: style.getPropertyValue("--av-topbar-h").trim(),
        tabbarH: style.getPropertyValue("--av-tabbar-h").trim(),
        tabClear: style.getPropertyValue("--av-tab-clear").trim(),
        safeBottom: style.getPropertyValue("--av-safe-bottom").trim(),
        zTabbar: style.getPropertyValue("--av-z-tabbar").trim(),
        zChrome: style.getPropertyValue("--av-z-chrome").trim(),
        zFullroute: style.getPropertyValue("--av-z-fullroute").trim(),
      };
    }, PHONE_ROOT_SELECTOR);

    expect(tokens).not.toBeNull();
    if (!tokens) return;
    expect(tokens.topbarH).toBe("50px");
    expect(tokens.tabbarH).toBe("58px");
    expect(tokens.tabClear).toBe("86px");
    expect(tokens.safeBottom).not.toBe("");
    expect(tokens.zChrome).toBe("20");
    expect(tokens.zTabbar).toBe("30");
    expect(tokens.zFullroute).toBe("50");

    // Bottom scroll clearance is real — the content has bottom padding ≥ AVTABCLEAR.
    const padding = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      const content = root?.querySelector('[data-role="phone-content"]') as HTMLElement | null;
      return content ? Number.parseInt(window.getComputedStyle(content).paddingBottom || "0", 10) : 0;
    }, PHONE_ROOT_SELECTOR);
    expect(padding).toBeGreaterThanOrEqual(86);
  });

  test("inputs in the shell are 16px minimum (no iOS auto-zoom)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    // Phase 1 ships with no inputs in the shell, but the rule must hold the
    // moment one mounts. We assert via a probe element appended under the
    // runtime root.
    const fontSize = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return 0;
      const probe = document.createElement("input");
      probe.type = "text";
      root.appendChild(probe);
      const size = Number.parseFloat(window.getComputedStyle(probe).fontSize || "0");
      probe.remove();
      return size;
    }, PHONE_ROOT_SELECTOR);
    expect(fontSize).toBeGreaterThanOrEqual(16);
  });

  test("keyboard inset hides the tab bar (no collision with the keyboard)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");

    // Simulate a soft-keyboard rise by writing the same CSS var the hook
    // publishes, then firing the visualViewport resize the shell listens to.
    await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (root) {
        root.style.setProperty("--mobile-keyboard-inset", "320px");
      }
      window.dispatchEvent(new Event("resize"));
      if (window.visualViewport) {
        window.visualViewport.dispatchEvent(new Event("resize"));
      }
    }, PHONE_ROOT_SELECTOR);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("desktop Aesthetic path stays untouched on a desktop viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAuthenticatedApi(page);
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("networkidle");

    // Desktop must NOT mount the phone shell — runtime root has no
    // is-phone / aesthetic archetype on desktop, and no phone shell exists.
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);
    await expect(page.locator(".rora-verse-runtime").first()).toBeVisible();
  });

  test("tablet-range viewport does NOT mount the phone shell", async ({ page }) => {
    // Aesthetic tablet uses MAIN_TABLET_MEDIA_QUERY which also requires
    // touch pointer characteristics — the strict tablet activation lives in
    // its own suite. The Phase 1 contract that must hold here is: the phone
    // shell is gated on the <600px phone media query AND must not appear
    // anywhere above it. 900x1200 sits well above the phone breakpoint.
    await page.setViewportSize({ width: 900, height: 1200 });
    await mockAuthenticatedApi(page);
    await page.goto("/verse/aesthetics/feed");
    await page.waitForLoadState("networkidle");

    // Phone shell + phone runtime marker must NOT mount above 600px.
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCount(0);
    await expect(page.locator('[data-role="phone-shell"]')).toHaveCount(0);

    // Runtime root is still mounted and not flagged as a phone.
    const runtime = page.locator(".rora-verse-runtime").first();
    await expect(runtime).toBeVisible();
    const dataVersePhone = await runtime.getAttribute("data-verse-phone");
    expect(dataVersePhone).not.toBe("true");
  });
});
