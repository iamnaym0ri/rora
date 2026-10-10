// Aesthetic Verse desktop + tablet capture matrix (2026-10-09 refinement).
//
// Not a regression test. Renders every reachable large-screen surface through
// the live-payload mock and writes one PNG per surface per viewport, plus a
// manifest, into AES_CAPTURE_DIR/<AES_CAPTURE_LABEL>/<project>/. Run once
// before the refinement ("before") and once after ("after") so the report can
// show matched pairs. Each step is best-effort: a missing control records a
// note instead of failing the matrix.

import { test, expect, Browser, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForAppReady, stabilizeForScreenshot } from "./helpers";
import { mockAestheticLargeScreen, DESKTOP_ROOT } from "./aestheticLargeScreenMock";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LABEL = process.env.AES_CAPTURE_LABEL || "scratch";
const OUT_ROOT = process.env.AES_CAPTURE_DIR || path.resolve(HERE, "../../test-results/aesthetic-captures");

type Viewport = { width: number; height: number; tag: string };

const DESKTOP_VIEWPORTS: Viewport[] = [
  { width: 1280, height: 800, tag: "desktop-1280x800" },
  { width: 1440, height: 900, tag: "desktop-1440x900" },
  { width: 1920, height: 1080, tag: "desktop-1920x1080" },
  { width: 1100, height: 800, tag: "edge-desktop-1100x800" },
];

const TABLET_VIEWPORTS: Viewport[] = [
  { width: 768, height: 1024, tag: "tablet-768x1024" },
  { width: 820, height: 1180, tag: "tablet-820x1180" },
  { width: 1024, height: 768, tag: "tablet-1024x768" },
  { width: 1180, height: 820, tag: "tablet-1180x820" },
  { width: 1366, height: 1024, tag: "tablet-touch-1366x1024" },
  { width: 600, height: 960, tag: "edge-tablet-600x960" },
  { width: 1099, height: 800, tag: "edge-tablet-1099x800" },
];

const manifest: Array<{ project: string; viewport: string; surface: string; file: string; note: string; errors: string[] }> = [];
const pageErrors: string[] = [];

function watchErrors(page: Page) {
  pageErrors.length = 0;
  page.on("pageerror", (error) => pageErrors.push(`pageerror: ${String(error.message).split("\n")[0].slice(0, 160)}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/ERR_CONNECTION_REFUSED|favicon/.test(text)) return;
    pageErrors.push(`console: ${text.split("\n")[0].slice(0, 160)}`);
  });
}

function outDir(project: string) {
  const dir = path.join(OUT_ROOT, LABEL, project);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function settle(page: Page, ms = 450) {
  await page.waitForTimeout(ms);
}

async function shot(page: Page, project: string, vp: Viewport, surface: string, note = "", fullPage = false) {
  const dir = outDir(project);
  const file = `${vp.tag}--${surface}.png`;
  await stabilizeForScreenshot(page);
  await settle(page, 250);
  await page.screenshot({ path: path.join(dir, file), fullPage, animations: "disabled" });
  manifest.push({ project, viewport: vp.tag, surface, file, note, errors: pageErrors.splice(0, pageErrors.length) });
}

async function tryStep(page: Page, label: string, fn: () => Promise<void>) {
  try {
    await fn();
    return "";
  } catch (error) {
    return `${label}: ${(error as Error).message.split("\n")[0].slice(0, 140)}`;
  }
}

async function overflowNote(page: Page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const h = de.scrollWidth > de.clientWidth + 1 ? `h-overflow:${de.scrollWidth - de.clientWidth}px` : "";
    return h;
  });
}

// ---------------------------------------------------------------- desktop

async function desktopMatrix(page: Page, project: string, vp: Viewport) {
  watchErrors(page);
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await mockAestheticLargeScreen(page, { unreadCount: 3 });
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 700);
  await shot(page, project, vp, "feed", await overflowNote(page));

  // Search dropdown
  let note = await tryStep(page, "search", async () => {
    await page.locator(".v-nav-search").first().click({ timeout: 5000 });
    await page.keyboard.type("gl");
    await settle(page, 500);
  });
  await shot(page, project, vp, "feed-search", note);
  await page.keyboard.press("Escape");
  await settle(page, 200);

  // Discovery filter
  note = await tryStep(page, "filter", async () => {
    await page.locator(".aest-disc__card").first().click({ timeout: 5000 });
    await settle(page, 500);
  });
  await shot(page, project, vp, "feed-filter", note);

  // Explore (from a fresh feed so the filter chip has not replaced the button)
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 500);
  note = await tryStep(page, "explore", async () => {
    await page.locator("button[title='Explore']").first().click({ timeout: 5000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "explore", note);
  await shot(page, project, vp, "explore-full", note, true);

  // Back to feed, open post focus
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 500);
  note = await tryStep(page, "postFocus", async () => {
    await page.locator("article.feed-card").first().click({ timeout: 5000 });
    await expect(page.locator(".v-postFocus").first()).toBeVisible({ timeout: 8000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "post-focus", note);
  await shot(page, project, vp, "post-focus-full", note, true);
  note = await tryStep(page, "postFocusEscape", async () => {
    await page.keyboard.press("Escape");
    await settle(page, 400);
  });
  await shot(page, project, vp, "post-focus-after-escape", note);

  // Profile (right region)
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  note = await tryStep(page, "profile", async () => {
    await page.locator(".v-nav-right .card.button-style, .v-nav-right [title='open profile'], .v-nav-right .v-nav-ic").first().click({ timeout: 5000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "profile", note);
  await shot(page, project, vp, "profile-full", note, true);

  // Profile expanded (click profile header area if present)
  note = await tryStep(page, "profileExpanded", async () => {
    const candidate = page.locator(".ap-expandBtn, button[title*='xpand'], button[aria-label*='xpand'], .ap-header button").first();
    await candidate.click({ timeout: 4000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "profile-expanded", note);

  // Tracker overlay
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  note = await tryStep(page, "tracker", async () => {
    await page.locator(".atrk-openBtn").first().click({ timeout: 5000 });
    await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
    await settle(page, 900);
  });
  await shot(page, project, vp, "tracker-overlay", note);
  await page.keyboard.press("Escape");
  await settle(page, 300);

  // Composer overlay
  note = await tryStep(page, "composer", async () => {
    await page.locator("button[title='Post']").first().click({ timeout: 5000 });
    await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "composer-overlay", note);
  await page.keyboard.press("Escape");
  await settle(page, 300);

  // Activity popover
  note = await tryStep(page, "activity", async () => {
    await page.locator("button[aria-label='activity']").first().click({ timeout: 5000 });
    await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "activity-popover", note);
  await page.keyboard.press("Escape");
  await settle(page, 300);

  // Hide mode
  note = await tryStep(page, "hideMode", async () => {
    await page.locator("button[title='Hide mode']").first().click({ timeout: 5000 });
    await settle(page, 500);
  });
  await shot(page, project, vp, "feed-hide-mode", note);

  // User overlay from a card author chip
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  note = await tryStep(page, "userOverlay", async () => {
    await page.locator("button.fc-user").first().click({ timeout: 5000 });
    await settle(page, 700);
  });
  await shot(page, project, vp, "user-overlay", note);
  await page.keyboard.press("Escape");

  // Chat room
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  note = await tryStep(page, "room", async () => {
    await page.locator("button.v-lobby-roomMain").first().click({ timeout: 5000 });
    await settle(page, 900);
  });
  await shot(page, project, vp, "chat-room", note);
  note = await tryStep(page, "roomEnter", async () => {
    const enter = page.locator("button:has-text('Enter'), button:has-text('Join'), button:has-text('enter')").first();
    await enter.click({ timeout: 3000 });
    await settle(page, 900);
  });
  await shot(page, project, vp, "chat-room-entered", note);

  // Private messages
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  note = await tryStep(page, "dm", async () => {
    await page.locator("button.v-lobby-roomMain:has-text('Private Messages')").first().click({ timeout: 5000 });
    await settle(page, 900);
  });
  await shot(page, project, vp, "private-messages", note);

  // Messages route
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/messages", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 700);
  await shot(page, project, vp, "messages-route", await overflowNote(page));

  // Settings route
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/settings", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 700);
  await shot(page, project, vp, "settings", await overflowNote(page));
  note = await tryStep(page, "settingsProfile", async () => {
    await page.locator(".v-nav-vertItem button:has-text('Privacy'), .v-navbar-vertical button:has-text('Privacy')").first().click({ timeout: 3000 });
    await settle(page, 500);
  });
  await shot(page, project, vp, "settings-privacy", note);

  // Keyboard focus ring sample
  await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
  await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
  await waitForAppReady(page, DESKTOP_ROOT);
  await settle(page, 400);
  for (let i = 0; i < 6; i += 1) await page.keyboard.press("Tab");
  await settle(page, 200);
  await shot(page, project, vp, "feed-keyboard-focus", "6 tabs from load");
}

// ---------------------------------------------------------------- tablet

async function tabletMatrix(browser: Browser, project: string, vp: Viewport) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: true,
    // Firefox's Playwright driver does not support `isMobile`; touch + viewport still select the tablet band.
    isMobile: project !== "firefox",
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  watchErrors(page);
  try {
    await mockAestheticLargeScreen(page, { unreadCount: 3 });
    const TABLET_ROOT = vp.width <= 1399 ? ".verse-surface.is-aesthetic-tablet" : DESKTOP_ROOT;
    await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
    await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
    await waitForAppReady(page, TABLET_ROOT);
    await settle(page, 700);
    await shot(page, project, vp, "feed", await overflowNote(page));

    let note = await tryStep(page, "explore", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/explore", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 700);
    });
    await shot(page, project, vp, "explore", note);

    note = await tryStep(page, "messages", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/messages", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 700);
    });
    await shot(page, project, vp, "messages", note);

    note = await tryStep(page, "messagesRoom", async () => {
      await page.locator("button.v-dmThread--tablet:not(.v-dmThread--global), button.v-dmThread, button.v-lobby-roomMain").first().click({ timeout: 4000 });
      await settle(page, 900);
    });
    await shot(page, project, vp, "messages-room", note);

    note = await tryStep(page, "board", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/board", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 700);
    });
    await shot(page, project, vp, "board", note);

    note = await tryStep(page, "profile", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/profile", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 700);
    });
    await shot(page, project, vp, "profile", note);
    await shot(page, project, vp, "profile-full", note, true);

    note = await tryStep(page, "postFocus", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 500);
      await page.locator("article.feed-card").first().click({ timeout: 5000 });
      await settle(page, 900);
    });
    await shot(page, project, vp, "post-focus", note);

    note = await tryStep(page, "trackerRail", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 500);
      await page.locator(".aest-tablet-tracker-rail__button").first().click({ timeout: 4000 });
      await settle(page, 900);
    });
    await shot(page, project, vp, "tracker-rail-open", note);

    note = await tryStep(page, "trackerOverlay", async () => {
      await page.locator(".aest-tablet-tracker-rail__actions button.is-primary, .atrk-openBtn").first().click({ timeout: 4000 });
      await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
      await settle(page, 900);
    });
    await shot(page, project, vp, "tracker-overlay", note);
    await page.keyboard.press("Escape");

    note = await tryStep(page, "composer", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 500);
      await page.locator(".aest-tablet-dock-btn--compose, button[title='Post']").first().click({ timeout: 4000 });
      await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
      await settle(page, 700);
    });
    await shot(page, project, vp, "composer-overlay", note);
    await page.keyboard.press("Escape");

    note = await tryStep(page, "activity", async () => {
      // Fresh feed first: the discovery drawer (if any) has no Escape dismissal (L-19) and would cover the topbar.
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/feed", { waitUntil: "commit" });
      await waitForAppReady(page, TABLET_ROOT);
      await settle(page, 500);
      await page.locator("button[aria-label='activity']").first().click({ timeout: 4000 });
      await expect(page.locator(".v-overlay-root").first()).toBeVisible({ timeout: 8000 });
      await settle(page, 700);
    });
    await shot(page, project, vp, "activity-popover", note);
    await page.keyboard.press("Escape");

    note = await tryStep(page, "settings", async () => {
      await page.evaluate(() => window.history.replaceState(null, "", window.location.href)).catch(() => {});
      await page.goto("/verse/aesthetics/settings", { waitUntil: "commit" });
      await waitForAppReady(page, ".verse-surface");
      await settle(page, 700);
    });
    await shot(page, project, vp, "settings", note);
  } finally {
    await context.close();
  }
}

test.describe("aesthetic large-screen capture matrix", () => {
  test.describe.configure({ mode: "default", timeout: 420_000 });

  for (const vp of DESKTOP_VIEWPORTS) {
    test(`desktop ${vp.tag}`, async ({ page }, testInfo) => {
      test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
      await desktopMatrix(page, testInfo.project.name, vp);
    });
  }

  for (const vp of TABLET_VIEWPORTS) {
    test(`tablet ${vp.tag}`, async ({ browser }, testInfo) => {
      test.setTimeout(Number(process.env.AES_CAPTURE_TIMEOUT_MS) || 300_000);
      await tabletMatrix(browser, testInfo.project.name, vp);
    });
  }

  test.afterAll(async ({}, testInfo) => {
    const dir = outDir(testInfo.project.name);
    const file = path.join(dir, "manifest.json");
    const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
    fs.writeFileSync(file, JSON.stringify([...previous, ...manifest.filter((m) => m.project === testInfo.project.name)], null, 2));
  });
});
