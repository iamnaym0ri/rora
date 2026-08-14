// FINAL UI REALIGNMENT — Global self-verse Command Launcher proof.
//
// Route-level render proof for the shell-level floating launcher that replaces
// the old identity "Manage" banner button. Network is MOCKED; this proves the
// launcher (1) renders for an owner, (2) opens the role-aware Command Panel,
// and (3) remains available to an ordinary member for universal panel chrome.
// Uses the Hybrid Club (Hearth)
// recipe as a concrete host, but the launcher itself is recipe-agnostic.

import { expect, Page, Route, test } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const { compileVersePayload } = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOT_DIR = path.resolve(__dirname, "../../test-results/recipe-era/self-verse-recipe-construction");
const CHANNEL_HUB_FIXTURE = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "channel-hub.fixture.json"), "utf8"),
);
const VERSE_ID = 601;

function hearthPayload() {
  const cfg = {
    name: "Ember House",
    slug: "command-launcher-proof",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "hearth",
    hero: { type: "palette", value: "#e8a24a" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const LOUNGE = {
  ok: true,
  viewer: { isMember: true, canManage: true, canDrop: true, canSetMood: true, canLeaveTrace: true },
  ambient: { state: { kind: "mood", label: "slow & golden", warmth: 70 }, tokens: {} },
  presence: { activeMemberCount: 2, recentTraces: [] },
  drops: [],
  pinnedDrop: { ok: true, pin: null, target: null, hiddenTarget: false },
  analytics: { supportState: {} },
  setup: {},
  supportState: {},
  hostSteward: { available: true, health: {}, setup: {}, supportState: {}, moderation: { available: true, queueSize: 0 }, invite: { available: true } },
  availability: { drops: true, pins: true, available: true },
};

const PROMPT = {
  ok: true,
  recipeKey: "hearth",
  viewer: { canManage: true, canRespond: true, subaccountId: 9001 },
  livePrompt: { id: "p1", text: "What’s the smallest good thing today?", responseShape: "short_text", responseOptions: [], status: "live" },
  viewerResponse: null,
  recentResponses: [],
  reactions: {},
  responseCount: 0,
  setup: { firstPromptComplete: true },
};

async function mockHybrid(page: Page, role: string) {
  const { cfg, payload } = hearthPayload();
  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();
    if (p.includes("/verses/resolve/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) });
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          manifest: payload.manifest, verseType: "aesthetic_club",
          verse: { id: VERSE_ID, verse_id: VERSE_ID, slug: cfg.slug, name: cfg.name, owner_user_id: 1001, member_count: 2, template_key: "aesthetic_club", builder_config: cfg, manifest: payload.manifest, routes: payload.routes },
          subAcc: { id: 9001, user_id: 1001, verse_id: VERSE_ID, versetype: "aesthetic_club", username: "visual_user", profiledata: { username: "visual_user", displayName: "Visual User", name: "Visual User" }, membership: { role, status: "active" } },
        }),
      });
    }
    if (p === `/verses/${VERSE_ID}/members`) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          owner_user_id: 1001,
          members: [
            { id: 1001, subaccount_id: 9001, role: "owner",  display_name: "Visual User", username: "visual_user", joined_at: "2025-12-01T00:00:00Z" },
            { id: 1002, subaccount_id: 9002, role: "member", display_name: "Ada Member", username: "ada", joined_at: "2026-01-02T00:00:00Z", bio: "Here for the soft prompts." },
          ],
        }),
      });
    }
    if (p === `/verses/${VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    if (p === `/verses/${VERSE_ID}/prompts/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PROMPT) });
    if (p === `/verses/${VERSE_ID}/hearth/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(LOUNGE) });
    if (p.endsWith("/verses/settings")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function mockChannelHub(page: Page) {
  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();
    if (p.includes("/verses/resolve/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ verseId: CHANNEL_HUB_FIXTURE.id }),
      });
    }
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          verse: CHANNEL_HUB_FIXTURE,
          manifest: CHANNEL_HUB_FIXTURE.manifest,
          subAcc: {
            id: 9001,
            user_id: 1001,
            versetype: "self_verse",
            username: "visual_user",
            membership: { role: "owner", status: "active" },
            profiledata: { username: "visual_user", name: "Visual User", displayName: "Visual User" },
          },
        }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/rooms`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rooms: CHANNEL_HUB_FIXTURE.rooms || [] }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/members`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          owner_user_id: 1001,
          members: [
            { id: 1001, subaccount_id: 9001, role: "owner", display_name: "Visual User", username: "visual_user", joined_at: "2025-12-01T00:00:00Z" },
            { id: 1002, subaccount_id: 9002, role: "member", display_name: "Ada Member", username: "ada", joined_at: "2026-01-02T00:00:00Z" },
          ],
        }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    }
    if (p === "/verses/chat/messages") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [] }) });
    }
    if (p.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function shot(name: string) {
  await fs.promises.mkdir(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

test("owner sees the launcher and it opens the command panel", async ({ page }) => {
  // Versioned storage reset: old top-left/expanded launcher settings must not
  // leak into the final top-right circular default.
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos");
      localStorage.removeItem("rora:selfVerseCmdLauncher:collapsed");
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos:v2");
      localStorage.setItem("rora:selfVerseCmdLauncher:collapsed:v2", "1");
    } catch { /* ignore */ }
  });
  await mockAuthenticatedApi(page);
  await mockHybrid(page, "owner");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/verse/command-launcher-proof/feed");
  await waitForAppReady(page, '[data-role="recipe-topbar"]');

  const launcher = page.locator(".rora-cmd-launcher__button");
  await expect(launcher).toBeVisible();
  await expect(page.locator(".rora-cmd-launcher__label")).toHaveCount(0);
  await expect(launcher.locator("svg")).toBeVisible();

  const launcherBox = await launcher.boundingBox();
  expect(launcherBox, "launcher geometry must be measurable").not.toBeNull();
  expect(Math.round(launcherBox!.width), "launcher must be circular").toBe(Math.round(launcherBox!.height));
  expect(launcherBox!.width, "desktop launcher size").toBeGreaterThanOrEqual(44);
  expect(1440 - (launcherBox!.x + launcherBox!.width), "launcher must default near top-right").toBeLessThanOrEqual(32);
  expect(launcherBox!.y, "launcher should sit in the upper-right control zone").toBeGreaterThanOrEqual(64);
  expect(launcherBox!.y, "launcher should clear topbar primary actions").toBeLessThanOrEqual(96);
  const launcherRadius = await launcher.evaluate((el) => window.getComputedStyle(el).borderRadius);
  expect(parseFloat(launcherRadius), "launcher must use a circular radius").toBeGreaterThanOrEqual(22);

  await page.evaluate(() => {
    window.history.pushState({ usr: { attemptedBrowserExit: true } }, "", "/app");
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  });
  await expect(page, "browser back/outside-verse attempts should snap back to the verse").toHaveURL(/\/verse\/command-launcher-proof\/feed$/);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("phase-06-command-launcher.png"), fullPage: false });
  await page.screenshot({ path: await shot("command-panel-admin-launcher-top-right.png"), fullPage: false });

  await launcher.click();
  await expect(page.locator(".v-overlay-root")).toBeVisible();
  const overlay = page.locator(".v-overlay-panel--command-panel").first();
  await expect(overlay).toBeVisible();
  const overlayBox = await overlay.boundingBox();
  expect(overlayBox, "command panel overlay geometry must be measurable").not.toBeNull();
  expect(overlayBox!.width, "desktop command panel must be page-sized").toBeGreaterThan(1100);
  expect(overlayBox!.height, "desktop command panel must be tall").toBeGreaterThan(700);
  await expect(page.locator('[data-role="command-panel-section-nav"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-section-button"]')).toHaveCount(10);
  await expect(page.locator('[data-role="command-panel-exit-verse"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-exit-verse"]')).toContainText("Exit Verse");

  const panel = page.locator('[data-role="command-panel"]').first();
  const commandItems = panel.locator('[data-role="command-panel-item"]');
  const commandCount = await commandItems.count();
  if (commandCount > 1) {
    const before = await panel.locator('[data-role="command-panel-item"].is-active').first().getAttribute("data-command-id");
    await page.keyboard.press("ArrowDown");
    const after = await panel.locator('[data-role="command-panel-item"].is-active').first().getAttribute("data-command-id");
    expect(after, "ArrowDown should move command row focus").not.toBe(before);
  }

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("command-panel-admin-desktop-open.png"), fullPage: false });

  await page.locator('[data-role="command-panel-section-button"][data-section="recipe"]').click();
  await expect(page.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "recipe");
  await expect(page.locator('[data-command-id="hearth:prompt"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("command-panel-admin-recipe-controls-desktop.png"), fullPage: false });
  await page.screenshot({ path: await shot("phase-06-command-panel-open.png"), fullPage: false });

  await page.locator('[data-role="command-panel-input"]').fill("mood");
  await expect(page.locator('[data-command-id="hearth:mood"]')).toBeVisible();

  // parking §6 — Members section is a first-class in-panel directory.
  await page.locator('[data-role="command-panel-input"]').fill("");
  await page.locator('[data-role="command-panel-section-button"][data-section="members"]').click();
  await expect(page.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "members");
  await expect(page.locator('[data-role="command-panel-member-search"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-member-row"]')).toHaveCount(2);

  // In-section search is separate from the global command search.
  await page.locator('[data-role="command-panel-member-search"]').fill("ada");
  await expect(page.locator('[data-role="command-panel-member-row"]')).toHaveCount(1);

  // Selecting a member opens a preview with role-aware actions (owner sees Member tools).
  await page.locator('[data-role="command-panel-member-row"][data-member-id="1002"]').click();
  await expect(page.locator('[data-role="command-panel-member-preview"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-member-action"][data-action="account"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-member-action"][data-action="moderate"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-member-action"][data-action="report"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("phase-03-command-panel-members.png"), fullPage: false });
  await page.screenshot({ path: await shot("command-panel-admin-members-desktop.png"), fullPage: false });

  await page.locator('[data-role="command-panel-member-search"]').fill("");
  await page.locator('[data-role="command-panel-input"]').fill("");
  await page.locator('[data-role="command-panel-section-button"][data-section="analytics"]').click();
  await page.locator('[data-command-id="stats:hearth"]').click();
  await expect(page.locator('[data-role="verse-stats-sheet"][data-stats-recipe="hearth"]')).toBeVisible();
  await expect(page.locator('[data-role="verse-stats-row"][data-key="messages"]')).toHaveCount(0);

  await page.locator('[data-role="sheet-close"]').click();
  await expect(page.locator(".v-overlay-root")).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await waitForAppReady(page, '[data-role="recipe-topbar"]');
  await page.locator(".rora-cmd-launcher__button").click();
  await expect(page.locator('[data-role="command-panel-section-nav"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-section-button"][data-section="support"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-exit-verse"]')).toBeVisible();
  const mobileOverlay = page.locator(".v-overlay-panel--command-panel").first();
  const mobileBox = await mobileOverlay.boundingBox();
  expect(mobileBox, "mobile command panel geometry must be measurable").not.toBeNull();
  expect(mobileBox!.width, "mobile command panel should be nearly full-width").toBeGreaterThanOrEqual(360);
  expect(mobileBox!.height, "mobile command panel should be nearly full-height").toBeGreaterThanOrEqual(780);
  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("command-panel-admin-mobile.png"), fullPage: false });

  await page.locator('[data-role="command-panel-exit-verse"]').click();
  await expect(page, "Exit Verse must leave through the explicit command panel action").toHaveURL(/\/main\/feed$/);
});

test("ordinary member sees the launcher for universal command panel chrome", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos");
      localStorage.removeItem("rora:selfVerseCmdLauncher:collapsed");
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos:v2");
      localStorage.setItem("rora:selfVerseCmdLauncher:collapsed:v2", "1");
    } catch { /* ignore */ }
  });
  await mockAuthenticatedApi(page);
  await mockHybrid(page, "member");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/verse/command-launcher-proof/feed");
  await waitForAppReady(page, '[data-role="recipe-topbar"]');

  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await page.locator(".rora-cmd-launcher__button").click();
  await expect(page.locator('[data-role="command-panel"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-exit-verse"]')).toBeVisible();
  await expect(page.locator('[data-role="command-panel-exit-verse"]')).toContainText("Exit Verse");
});

test("channel hub keeps the global launcher on the top-right anchor", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos");
      localStorage.removeItem("rora:selfVerseCmdLauncher:collapsed");
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos:v2");
      localStorage.setItem("rora:selfVerseCmdLauncher:collapsed:v2", "1");
    } catch { /* ignore */ }
  });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/verse/${CHANNEL_HUB_FIXTURE.slug}/feed`);
  await waitForAppReady(page, ".rora-cmd-launcher__button");

  const launcher = page.locator(".rora-cmd-launcher__button");
  await expect(launcher).toBeVisible();
  const launcherBox = await launcher.boundingBox();
  expect(launcherBox, "Channel Hub launcher geometry must be measurable").not.toBeNull();
  expect(1440 - (launcherBox!.x + launcherBox!.width), "Channel Hub launcher must use the top-right anchor").toBeLessThanOrEqual(32);
  expect(launcherBox!.y, "Channel Hub launcher should sit in the upper-right control zone").toBeGreaterThanOrEqual(104);
  expect(launcherBox!.y, "Channel Hub launcher should clear topbar primary actions").toBeLessThanOrEqual(132);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("command-panel-admin-channel-hub-launcher.png"), fullPage: false });

  await launcher.click();
  await expect(page.locator(".v-overlay-panel--command-panel")).toBeVisible();
  await expect(page.locator('[data-role="command-panel-section-nav"]')).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("command-panel-admin-channel-hub-panel.png"), fullPage: false });
});
