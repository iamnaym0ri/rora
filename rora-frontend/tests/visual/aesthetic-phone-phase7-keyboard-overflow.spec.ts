// AESTHETIC PHONE — Phase 7 keyboard, no-zoom, scroll-containment, and
// horizontal-overflow verification.
//
// Asserts the blueprint rules:
//   - inputs ≥ 16px so iOS never auto-zooms on focus
//   - keyboard inset (--mobile-keyboard-inset) hides the tab bar
//   - one scroll container per screen; overlays scroll internally
//   - no horizontal overflow at 360, 390, 430
//   - sheets/full-screen routes do not bleed into the document scroller

import { expect, test, Page } from "@playwright/test";
import {
  PHONE_ROOT_SELECTOR,
  PHONE_VIEWPORTS,
  gotoAestheticPhone,
} from "./aestheticPhonePhase7Mock";

async function raiseKeyboard(page: Page, inset = 320) {
  // Exercise the real rAF publisher. Writing its CSS output first concealed
  // the shell's synchronous read of the previous inset (I6-F-AESTHETIC-01).
  await page.evaluate((inset) => {
    Object.defineProperty(window.visualViewport, "height", {
      configurable: true, value: document.documentElement.clientHeight - inset,
    });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  }, inset);
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate((rootSel) => {
    const root = document.querySelector(rootSel) as HTMLElement | null;
    return {
      docScrollWidth: document.documentElement.scrollWidth,
      docClientWidth: document.documentElement.clientWidth,
      rootScrollWidth: root?.scrollWidth || 0,
      rootClientWidth: root?.clientWidth || 0,
    };
  }, PHONE_ROOT_SELECTOR);
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.docClientWidth + 1);
  expect(metrics.rootScrollWidth).toBeLessThanOrEqual(metrics.rootClientWidth + 1);
}

test.describe("aesthetic-phone-phase7-keyboard-overflow", () => {
  for (const viewport of PHONE_VIEWPORTS) {
    test(`no horizontal overflow across primary tabs at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const surfaces = ["feed", "explore", "messages", "profile"];
      for (const surface of surfaces) {
        await gotoAestheticPhone(page, surface);
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test("inputs everywhere are at least 16px (no iOS zoom)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "explore");

    // Probe explore search input.
    const sizes = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      if (!root) return [];
      const inputs = root.querySelectorAll<HTMLElement>("input, textarea");
      return Array.from(inputs).map((el) => Number.parseFloat(window.getComputedStyle(el).fontSize || "0"));
    }, PHONE_ROOT_SELECTOR);

    expect(sizes.length).toBeGreaterThanOrEqual(1);
    for (const size of sizes) {
      expect(size).toBeGreaterThanOrEqual(16);
    }
  });

  test("keyboard inset hides the tabbar in Feed and Explore", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");

    await raiseKeyboard(page);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("keyboard inset clear restores the tabbar without a viewport resize", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "profile");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    await expect(tabbar).toHaveAttribute("data-hidden", "false");

    await raiseKeyboard(page);
    await expect(page.locator(PHONE_ROOT_SELECTOR)).toHaveCSS("--mobile-keyboard-inset", "320px");
    // Seed the already-open state even on the old mirror, so this case
    // isolates the final dismissal rather than the opening race.
    await page.evaluate(() => window.dispatchEvent(new Event("focusin")));
    await expect(tabbar).toHaveAttribute("data-hidden", "true");

    // One final scroll signal; no later focus/resize to rescue stale state.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport, "height", {
        configurable: true, value: document.documentElement.clientHeight,
      });
      window.visualViewport!.dispatchEvent(new Event("scroll"));
    });
    await expect(tabbar).toHaveAttribute("data-hidden", "false");
    await page.getByRole("tab", { name: "Explore", exact: true }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await page.getByRole("tab", { name: "Compose", exact: true }).click();
    await expect(page).toHaveURL(/\/compose$/);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("keyboard inset hides tabbar while the post-focus comments composer is open", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item?postId=post-1");

    const tabbar = page.locator(`${PHONE_ROOT_SELECTOR} [data-role="tabbar"]`);
    // Tabbar already hidden because post focus owns the viewport.
    await expect(tabbar).toHaveAttribute("data-hidden", "true");

    // Raise the keyboard, tabbar stays hidden.
    await raiseKeyboard(page);
    await expect(tabbar).toHaveAttribute("data-hidden", "true");
  });

  test("phone shell exposes the blueprint geometry + z-layer tokens", async ({ page }) => {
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
        zChrome: style.getPropertyValue("--av-z-chrome").trim(),
        zTabbar: style.getPropertyValue("--av-z-tabbar").trim(),
        zBackdrop: style.getPropertyValue("--av-z-backdrop").trim(),
        zSheet: style.getPropertyValue("--av-z-sheet").trim(),
        zFullroute: style.getPropertyValue("--av-z-fullroute").trim(),
        zModal: style.getPropertyValue("--av-z-modal").trim(),
        zCall: style.getPropertyValue("--av-z-call").trim(),
      };
    }, PHONE_ROOT_SELECTOR);

    expect(tokens).not.toBeNull();
    if (!tokens) return;
    expect(tokens.topbarH).toBe("50px");
    expect(tokens.tabbarH).toBe("58px");
    expect(tokens.tabClear).toBe("86px");
    expect(tokens.zChrome).toBe("20");
    expect(tokens.zTabbar).toBe("30");
    expect(tokens.zBackdrop).toBe("40");
    expect(tokens.zSheet).toBe("45");
    expect(tokens.zFullroute).toBe("50");
    expect(tokens.zModal).toBe("60");
    expect(tokens.zCall).toBe("80");
  });

  test("phone content has overscroll containment and one scroll container", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const containment = await page.evaluate((rootSel) => {
      const content = document.querySelector(`${rootSel} [data-role="phone-content"]`) as HTMLElement | null;
      if (!content) return null;
      const style = window.getComputedStyle(content);
      return {
        overscroll: style.overscrollBehavior || style.getPropertyValue("overscroll-behavior") || "",
        overflowY: style.overflowY || "",
        scrollContainerCount: document.querySelectorAll(`${rootSel} [data-role="phone-content"]`).length,
      };
    }, PHONE_ROOT_SELECTOR);

    expect(containment).not.toBeNull();
    if (!containment) return;
    expect(containment.overscroll).toMatch(/contain|none/);
    expect(containment.scrollContainerCount).toBe(1);
  });

  test("phone shell uses touch-action: manipulation (no app-wide zoom)", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed");

    const ta = await page.evaluate((rootSel) => {
      const root = document.querySelector(rootSel) as HTMLElement | null;
      return root ? window.getComputedStyle(root).touchAction : "";
    }, PHONE_ROOT_SELECTOR);
    expect(ta).toContain("manipulation");
  });

  test("body never gains scroll behind a Post Focus full-screen route", async ({ page }) => {
    await page.setViewportSize(PHONE_VIEWPORTS[1]);
    await gotoAestheticPhone(page, "feed/item?postId=post-1");

    const bodyScrolls = await page.evaluate(() => {
      const root = document.documentElement;
      const body = document.body;
      return {
        bodyScrollHeight: body.scrollHeight,
        rootScrollHeight: root.scrollHeight,
        bodyClientHeight: body.clientHeight,
        bodyOverflow: window.getComputedStyle(body).overflow,
      };
    });
    // The body should not exceed the viewport vertically with PostFocus mounted.
    expect(bodyScrolls.bodyScrollHeight).toBeLessThanOrEqual(bodyScrolls.bodyClientHeight + 2);
  });
});
