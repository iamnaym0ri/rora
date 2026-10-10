// Aesthetic Verse desktop + tablet refinement (2026-10-09) — focused checks
// for the new responsive/interaction risks and the protection boundaries.
//
// These are deliberately few and behavioural: scope marker placement, the
// post-focus stage no longer collapsing, the tablet dock contract, overlay
// Escape/focus, keyboard reachability, no horizontal overflow, and a
// stylesheet scope guard. They do not restate CSS declarations.

import { expect, test, Browser, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForAppReady } from "./helpers";
import { mockAestheticLargeScreen, DESKTOP_ROOT } from "./aestheticLargeScreenMock";
import { mockAestheticPhonePhase7 } from "./aestheticPhonePhase7Mock";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PHONE_ROOT = '.rora-verse-runtime.is-phone[data-archetype="aesthetic"]';
const TABLET_ROOT = ".verse-surface.is-aesthetic-tablet";
const LARGE_SHEET = path.resolve(HERE, "../../src/verses/aestheticLarge/verse-aesthetic-large.css");

async function tabletContext(browser: Browser, viewport = { width: 820, height: 1180 }) {
  // Firefox's driver rejects `isMobile`; touch + viewport width still select the tablet band.
  const isMobile = browser.browserType().name() !== "firefox";
  return browser.newContext({ viewport, hasTouch: true, isMobile, deviceScaleFactor: 2 });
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
      .filter((part) => !part.includes("[data-aesthetic-large") && !part.startsWith("body.is-aesthetic-tablet-ui .aest-tablet-"));
    expect(offenders).toEqual([]);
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
