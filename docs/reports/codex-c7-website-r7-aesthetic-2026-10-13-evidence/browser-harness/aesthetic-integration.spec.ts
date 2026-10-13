// Aesthetic Verse desktop + tablet refinement (2026-10-09) — focused checks
// for the new responsive/interaction risks and the protection boundaries.
//
// These are deliberately few and behavioural: scope marker placement, the
// post-focus stage no longer collapsing, the tablet dock contract, overlay
// Escape/focus, keyboard reachability, no horizontal overflow, and a
// stylesheet scope guard. They do not restate CSS declarations.

import { expect, test } from "./guard";
import type { Browser, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForAppReady } from "../../tests/visual/helpers";
import { mockAestheticLargeScreen, DESKTOP_ROOT } from "../../tests/visual/aestheticLargeScreenMock";
import { mockAestheticPhonePhase7 } from "../../tests/visual/aestheticPhonePhase7Mock";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';
const TABLET_ROOT = ".verse-surface.is-aesthetic-tablet";
const LARGE_SHEET = path.resolve(HERE, "../../src/verses/aestheticLarge/verse-aesthetic-large.css");

async function tabletContext(browser: Browser, viewport = { width: 820, height: 1180 }) {
  // Firefox's driver rejects `isMobile`; touch + viewport width still select the tablet band.
  const isMobile = browser.browserType().name() !== "firefox";
  return browser.newContext({ viewport, hasTouch: true, isMobile, deviceScaleFactor: 2 });
}

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1";

async function markerState(page: Page) {
  return page.evaluate(() => ({
    root: document.querySelector(".rora-verse-runtime")?.getAttribute("data-aesthetic-large") ?? null,
    body: document.body.getAttribute("data-aesthetic-large"),
  }));
}

async function longPress(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("no box for long-press target");
  const init = { pointerType: "touch", isPrimary: true, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
  await target.dispatchEvent("pointerdown", init);
  await page.waitForTimeout(700);
  await target.dispatchEvent("pointerup", init);
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);
}

test.describe("scope marker", () => {
  test("desktop stamps data-aesthetic-large=desktop on the runtime root", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, DESKTOP_ROOT);
    await expect(page.locator(".rora-verse-runtime[data-aesthetic-large='desktop']")).toHaveCount(1);
    await expect(page.locator(".rora-verse-runtime.is-phone")).toHaveCount(0);
  });

  test("tablet stamps data-aesthetic-large=tablet", async ({ browser }) => {
    const context = await tabletContext(browser);
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    await expect(page.locator(".rora-verse-runtime[data-aesthetic-large='tablet']")).toHaveCount(1);
    await context.close();
  });

  test("phone never carries the marker and keeps its own shell", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox", deviceScaleFactor: 2 });
    const page = await context.newPage();
    await mockAestheticPhonePhase7(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await expect(page.locator("[data-aesthetic-large]")).toHaveCount(0);
    await expect(page.locator(`${PHONE_ROOT} [data-role="tabbar"]`)).toBeVisible();
    await expect(page.locator(".aest-tablet-bottom-dock")).toHaveCount(0);
    await context.close();
  });

  test("the edge just below the phone band is still the phone", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 599, height: 900 }, hasTouch: true, isMobile: browser.browserType().name() !== "firefox", deviceScaleFactor: 2 });
    const page = await context.newPage();
    await mockAestheticPhonePhase7(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await expect(page.locator("[data-aesthetic-large]")).toHaveCount(0);
    await context.close();
  });
});

test.describe("stylesheet scope guard", () => {
  test("every rule in verse-aesthetic-large.css is scoped to a large-screen hook", () => {
    const css = fs.readFileSync(LARGE_SHEET, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const selectors: string[] = [];
    let depth = 0;
    let buffer = "";
    for (const ch of css) {
      if (ch === "{") {
        const sel = buffer.trim();
        if (depth === 0 || !sel.startsWith("@")) selectors.push(sel);
        buffer = "";
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        buffer = "";
      } else {
        buffer += ch;
      }
    }
    const offenders = selectors
      .filter((sel) => sel && !sel.startsWith("@") && !/^(from|to|\d+%)$/.test(sel))
      .flatMap((sel) => sel.split(",").map((part) => part.trim()))
      .filter((part) => part && !part.startsWith("@"))
      .filter((part) => !part.includes("[data-aesthetic-large"));
    expect(offenders).toEqual([]);
    // Body-level rules hang off the mirrored marker, never off R2's
    // `body.is-aesthetic-tablet-ui` class (which a phone held in landscape
    // also carries).
    const bodyRules = selectors
      .flatMap((sel) => sel.split(",").map((part) => part.trim()))
      .filter((part) => part.startsWith("body"));
    expect(bodyRules.filter((part) => !part.startsWith('body[data-aesthetic-large="tablet"] .aest-tablet-'))).toEqual([]);
    expect(css.includes("is-aesthetic-tablet-ui")).toBe(false);
    expect(css.includes("!important")).toBe(false);
  });
});

test.describe("desktop layout + interaction", () => {
  test("post focus keeps the post column usable at 1440 and stays sane at 1280", async ({ page }) => {
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await mockAestheticLargeScreen(page);
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, DESKTOP_ROOT);
      await page.locator("article.feed-card").first().click({ timeout: 5000 });
      await expect(page.locator(".v-postFocus-center")).toBeVisible({ timeout: 8000 });
      const widthPx = await page.locator(".v-postFocus-center").evaluate((node) => node.getBoundingClientRect().width);
      expect(widthPx).toBeGreaterThan(260);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("composer overlay: Escape closes it and focus returns to the opener", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, DESKTOP_ROOT);
    const opener = page.locator("button.af-btnPost").first();
    await opener.focus();
    await opener.press("Enter");
    const dialog = page.locator(".v-overlay-root[role='dialog']");
    await expect(dialog).toBeVisible({ timeout: 8000 });
    await expect(page.locator(".verse-surface")).toHaveAttribute("aria-hidden", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0, { timeout: 8000 });
    await expect(opener).toBeFocused();
  });

  test("feed header controls are labelled and keyboard reachable", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, DESKTOP_ROOT);
    await expect(page.locator(".af-btnExplore")).toHaveAttribute("aria-label", /Find a vibe/);
    await expect(page.locator(".af-btnPost")).toHaveAttribute("aria-label", "Create post");
    const hide = page.locator("button[title='Hide mode']");
    await expect(hide).toHaveAttribute("aria-pressed", "false");
    await hide.focus();
    await page.keyboard.press("Space");
    await expect(hide).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".v-nav-eyebrow")).toHaveText(/Aesthetic/);
    await expect(page.locator(".v-nav-aestheticTitle .v-nav-titleText")).toHaveText("Feed");
    await expect(page.locator(".af-title")).toHaveText("For you");
  });

  test("section title follows the surface", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, DESKTOP_ROOT);
    await page.locator("button[title='Explore']").first().click({ timeout: 5000 });
    await expect(page.locator(".v-nav-aestheticTitle .v-nav-titleText")).toHaveText("Explore");
    await page.goto("/verse/aesthetics/settings", { waitUntil: "commit" });
    await waitForAppReady(page, DESKTOP_ROOT);
    await expect(page.locator(".v-nav-aestheticTitle .v-nav-titleText")).toHaveText("Settings");
  });

  for (const viewport of [{ width: 1100, height: 800 }, { width: 1280, height: 800 }, { width: 1920, height: 1080 }]) {
    test(`no horizontal overflow at ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await mockAestheticLargeScreen(page);
      for (const route of ["feed", "messages", "settings"]) {
        await page.goto(`/verse/aesthetics/${route}`, { waitUntil: "commit" });
        await waitForAppReady(page, DESKTOP_ROOT);
        await expectNoHorizontalOverflow(page);
      }
    });
  }
});

test.describe("tablet dock + touch", () => {
  test("dock exposes six labelled tabs with an elevated compose action", async ({ browser }) => {
    const context = await tabletContext(browser);
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    const tabs = page.locator(".aest-tablet-bottom-dock [data-tab]");
    await expect(tabs).toHaveCount(6);
    const order = await tabs.evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-tab")));
    expect(order).toEqual(["feed", "explore", "compose", "messages", "board", "profile"]);
    await expect(page.locator(".aest-tablet-bottom-dock [data-tab='feed']")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".aest-tablet-bottom-dock .main-dock-btn")).toHaveCount(0);
    for (const tab of await tabs.all()) {
      const box = await tab.boundingBox();
      expect(box?.height || 0).toBeGreaterThanOrEqual(44);
    }
    await page.locator(".aest-tablet-bottom-dock [data-tab='compose']").tap();
    await expect(page.locator(".v-overlay-root[role='dialog']")).toBeVisible({ timeout: 8000 });
    await page.keyboard.press("Escape");
    await expect(page.locator(".v-overlay-root")).toHaveCount(0, { timeout: 8000 });
    await page.locator(".aest-tablet-bottom-dock [data-tab='messages']").tap();
    await expect(page).toHaveURL(/\/verse\/aesthetics\/messages/);
    await expect(page.locator(".aest-tablet-bottom-dock [data-tab='messages']")).toHaveAttribute("aria-selected", "true");
    await expectNoHorizontalOverflow(page);
    await context.close();
  });

  test("portrait and landscape keep the dock, drawer and rail usable", async ({ browser }) => {
    for (const viewport of [{ width: 768, height: 1024 }, { width: 1180, height: 820 }, { width: 1024, height: 768 }]) {
      const context = await tabletContext(browser, viewport);
      const page = await context.newPage();
      await mockAestheticLargeScreen(page);
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await expectNoHorizontalOverflow(page);
      await expect(page.locator(".aest-tablet-bottom-dock")).toBeVisible();
      await page.locator(".aest-tablet-feed-fab").tap();
      await expect(page.locator(".aest-tablet-drawer-left")).toBeVisible();
      await page.locator(".aest-tablet-drawer-close").tap();
      await expect(page.locator(".aest-tablet-drawer-left")).toHaveCount(0);
      await page.locator(".aest-tablet-tracker-rail__button").tap();
      await expect(page.locator(".aest-tablet-tracker-rail__widget")).toBeVisible();
      await context.close();
    }
  });
});

// Phone-landscape preservation (2026-10-10). A phone held in landscape is
// 600–1099px wide, so the untouched classification renders the TABLET branch
// for it. That path must stay R2's: no marker, R2's dock, R2's feed header.
test.describe("phone-landscape preservation", () => {
  for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 932, height: 430 }]) {
    test(`a phone held in landscape (${viewport.width}x${viewport.height}) keeps R2's tablet branch`, async ({ browser }) => {
      const context = await tabletContext(browser, viewport);
      const page = await context.newPage();
      await mockAestheticLargeScreen(page);
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      expect(await markerState(page)).toEqual({ root: null, body: null });
      await expect(page.locator(".main-bottom-dock.aest-tablet-bottom-dock")).toBeVisible();
      await expect(page.locator(".aest-tablet-bottom-dock [data-tab]")).toHaveCount(0);
      await expect(page.locator(".aest-tablet-dock-btn__label")).toHaveCount(0);
      await expect(page.locator(".v-nav-eyebrow")).toHaveCount(0);
      expect(await page.locator(".af-title").first().evaluate((node) => node.tagName)).toBe("DIV");
      await page.locator(".aest-tablet-feed-fab").first().tap();
      await expect(page.locator(".aest-tablet-drawer-left")).toBeVisible();
      await expect(page.locator(".aest-tablet-drawer-left[role='dialog']")).toHaveCount(0);
      await context.close();
    });
  }

  test("rotating a phone never mounts the large-screen presentation", async ({ browser }) => {
    const context = await tabletContext(browser, { width: 390, height: 844 });
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, PHONE_ROOT);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.locator(TABLET_ROOT)).toBeVisible({ timeout: 30_000 });
    expect(await markerState(page)).toEqual({ root: null, body: null });
    await expect(page.locator(".main-bottom-dock.aest-tablet-bottom-dock")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator(PHONE_ROOT)).toBeVisible({ timeout: 30_000 });
    expect(await markerState(page)).toEqual({ root: null, body: null });
    await context.close();
  });

  test("a phone user agent keeps R2's path even on a wide viewport", async ({ browser }) => {
    const isMobile = browser.browserType().name() !== "firefox";
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile, deviceScaleFactor: 2, userAgent: IPHONE_UA });
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    expect(await markerState(page)).toEqual({ root: null, body: null });
    await context.close();
  });

  test("a tablet keeps the presentation when the keyboard shortens its viewport", async ({ browser }) => {
    const isMobile = browser.browserType().name() !== "firefox";
    const context = await browser.newContext({ viewport: { width: 1180, height: 420 }, screen: { width: 1180, height: 820 }, hasTouch: true, isMobile, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    // Firefox (and any driver without screen emulation) reports the viewport
    // as the screen, which is not what a tablet with its keyboard up reports.
    const screenHeight = await page.evaluate(() => window.screen.height);
    if (screenHeight !== 820) {
      await context.close();
      test.skip(true, `this browser does not emulate the screen size (reports ${screenHeight}px)`);
    }
    expect(await markerState(page)).toEqual({ root: "tablet", body: "tablet" });
    await context.close();
  });

  test("a touch-less screen under 600px (desktop zoom) keeps the presentation", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    expect(await markerState(page)).toEqual({ root: "tablet", body: "tablet" });
    await context.close();
  });
});

// L-18 / L-19 (2026-10-10): dismissal and focus for the tablet feed's layers,
// on the target tablet only.
test.describe("tablet layer dismissal", () => {
  test("discovery drawer is a dialog: focus moves in, stays in, Escape closes, focus returns", async ({ browser }) => {
    const context = await tabletContext(browser);
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    const fab = page.locator(".aest-tablet-feed-fab");
    await fab.focus();
    await page.keyboard.press("Enter");
    const drawer = page.locator(".aest-tablet-drawer-left[role='dialog'][aria-modal='true']");
    await expect(drawer).toHaveAttribute("aria-label", "Discovery");
    await expect(page.locator(".aest-tablet-drawer-close")).toBeFocused();
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press(index % 3 === 2 ? "Shift+Tab" : "Tab");
      expect(await drawer.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(page.locator(".aest-tablet-drawer-left")).toHaveCount(0);
    await expect(fab).toBeFocused();
    await context.close();
  });

  test("hide menu: labelled, Escape closes it, an outside tap closes it without opening a post", async ({ browser }) => {
    const context = await tabletContext(browser);
    const page = await context.newPage();
    await mockAestheticLargeScreen(page);
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    await longPress(page, "article.feed-card");
    const menu = page.locator(".aest-tablet-hideMenu[role='menu']");
    await expect(menu).toHaveAttribute("aria-label", "Post actions");
    await expect(page.locator(".aest-tablet-hideMenu [role='menuitem']")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.locator(".aest-tablet-hideMenu")).toHaveCount(0);
    await longPress(page, "article.feed-card");
    await expect(menu).toBeVisible();
    await page.waitForTimeout(400);
    const url = page.url();
    await page.touchscreen.tap(12, 300);
    await expect(page.locator(".aest-tablet-hideMenu")).toHaveCount(0);
    await expect(page.locator(".aest-tablet-hideMenu-backdrop")).toHaveCount(0);
    expect(page.url()).toBe(url);
    await expect(page.locator(".v-postFocus-center")).toHaveCount(0);
    await context.close();
  });
});
