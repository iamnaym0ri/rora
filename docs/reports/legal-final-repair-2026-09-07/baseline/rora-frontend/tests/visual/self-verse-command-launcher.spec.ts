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

function channelHubManifest() {
  const cfg = {
    name: CHANNEL_HUB_FIXTURE.name,
    slug: CHANNEL_HUB_FIXTURE.slug,
    tone: "expressive",
    privacy: "invite_only",
    archetype: "chat_community",
    recipe: "channel_hub",
    recipeStarter: "topic_network",
    hero: { type: "palette", value: "#7c5cff" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: CHANNEL_HUB_FIXTURE.id });
  if (!out.valid) throw new Error(`channel hub compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return out.payload.manifest;
}

const CHANNEL_HUB_MANIFEST = channelHubManifest();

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

function responsiveTelemetry(scope: string) {
  const currentStart = "2026-08-23T17:00:00.000Z";
  if (scope === "diagnostics") {
    return {
      available: true,
      scope,
      window: "24h",
      historyStartsAt: "2026-08-22T17:00:00.000Z",
      rows: [],
      health: {
        version: 3,
        historyStartsAt: "2026-08-22T17:00:00.000Z",
        coverage: {
          label: "Monitoring coverage",
          attestation: "complete",
          envelope: { state: "ok", value: 288 },
          expected: { state: "ok", value: 288 },
          missed: { state: "ok", value: 0 },
          longestGapSeconds: { state: "ok", value: 0 },
          writersObserved: { state: "ok", value: 2 },
        },
        probes: {
          label: "Automatic check-ins",
          cadenceSeconds: 300,
          readOk: true,
          signals: [
            { metricKey: "fixture.saves", label: "Saving changes", freshness: "not_probed", reason: "write_probe_not_authorized", targets: [] },
            { metricKey: "fixture.loads", label: "Loading the Verse", freshness: "fresh", substrateState: "available", observationAge: { state: "ok", value: 120 }, targets: [] },
            { metricKey: "fixture.chat", label: "Live chat", freshness: "fresh", substrateState: "available", observationAge: { state: "ok", value: 120 }, targets: [] },
          ],
        },
        claims: [],
        claimStatus: { status: "nothing_unusual", text: "No unusual conditions were measured." },
        current: [
          { key: "last_successful_write", label: "Last successful save", kind: "timestamp", envelope: { state: "ok", value: Date.parse("2026-08-23T16:58:00.000Z") } },
          { key: "failed_writes", label: "Failed saves", kind: "counter", envelope: { state: "ok", value: 0 } },
          { key: "degraded_reads", label: "Slow loads", kind: "counter", envelope: { state: "ok", value: 0 } },
          { key: "dependencies_unavailable", label: "Unavailable parts", kind: "counter", envelope: { state: "ok", value: 0 } },
          { key: "slowest_observed_read_hour", label: "Slowest loading hour", kind: "duration", envelope: { state: "ok", value: 842 } },
        ],
        history: [],
      },
    };
  }

  const definitions = [
    ["entity.channels.count", "Channels", "entity", 7],
    ["entity.messages.count", "Messages", "entity", 23],
    ["entity.rooms.count", "Rooms", "entity", 3],
    ["moderation.reports.waiting", "Reports waiting", "moderation", 0],
    ["membership.join_requests.waiting", "Join requests", "membership", 0],
    ["membership.people.count", "People here", "membership", 4],
    ["entity.posts.count", "Posts", "entity", 12],
  ] as const;
  const currentRows = definitions.map(([metricKey, label, family, value]) => ({
    metricKey,
    family,
    label,
    kind: "gauge",
    bucket: { kind: "current", start: currentStart },
    coordinate: { kind: "verse", key: "all" },
    sliced: false,
    values: { value: { state: "ok", value } },
  }));
  const slicedRows = ["2001", "2002", "2003", "2010", "2011", "2012"].map((key, index) => ({
    metricKey: "entity.messages.count",
    family: "entity",
    label: "Messages",
    kind: "gauge",
    bucket: { kind: "current", start: currentStart },
    coordinate: { kind: "channel", key },
    sliced: true,
    values: { value: { state: "ok", value: index + 1 } },
  }));
  const historyRows = Array.from({ length: 12 }, (_, index) => ([
    {
      metricKey: "activity.requests",
      family: "activity",
      label: "Recorded activity",
      kind: "counter",
      bucket: { kind: "hour", start: `2026-08-23T${String(index + 1).padStart(2, "0")}:00:00.000Z` },
      coordinate: { kind: "verse", key: "all" },
      sliced: false,
      values: {
        events: { state: "ok", value: index + 2 },
        unique_actors: { state: "ok", value: (index % 3) + 1 },
      },
    },
    {
      metricKey: "entity.channels.count",
      family: "entity",
      label: "Channels",
      kind: "gauge",
      bucket: { kind: "hour", start: `2026-08-23T${String(index + 1).padStart(2, "0")}:00:00.000Z` },
      coordinate: { kind: "verse", key: "all" },
      sliced: false,
      values: { value: { state: "ok", value: 7 } },
    },
  ])).flat();

  return {
    available: true,
    scope: "analytics",
    window: "7d",
    historyStartsAt: "2026-08-22T17:00:00.000Z",
    retention: { eventsDays: 90, hourlyDays: 400, dailyDays: 1095, slicedDays: 400 },
    dimensions: [{
      key: "channel",
      label: "Channel",
      values: {
        2001: "start-here",
        2002: "announcements",
        2003: "rules",
        2010: "general",
        2011: "introductions",
        2012: "questions",
      },
    }],
    rows: [...currentRows, ...slicedRows, ...historyRows],
  };
}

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

async function mockChannelHub(page: Page, { currentContract = false } = {}) {
  const manifest = currentContract ? CHANNEL_HUB_MANIFEST : CHANNEL_HUB_FIXTURE.manifest;
  const serviceState = { attached: false, attachWrites: 0 };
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
          verse: { ...CHANNEL_HUB_FIXTURE, manifest },
          manifest,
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
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/operational-telemetry`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ telemetry: responsiveTelemetry(url.searchParams.get("scope") || "analytics") }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/recipeState`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ recipe_state: { setup_tasks: [{ key: "copy-invite", completed: false }] } }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/services` && method === "GET") {
      const service = {
        serviceKey: "fixture_service",
        label: "Fixture service",
        summary: "Reads the data this Verse explicitly grants.",
        panelSection: "moderation",
        ownerManaged: true,
      };
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          services: {
            outletSchemaVersion: 1,
            state: "ok",
            reason: null,
            attached: serviceState.attached ? [{
              ...service,
              state: "active",
              boundaryHealth: {},
              taps: [],
              results: [],
            }] : [],
            available: serviceState.attached ? [] : [{
              ...service,
              classLabels: [
                { classKey: "activity", label: "Activity events", carriesActorIdentity: true, required: true },
                { classKey: "rollups", label: "Computed history", carriesActorIdentity: false, required: true },
              ],
            }],
          },
        }),
      });
    }
    if (p === `/verses/${CHANNEL_HUB_FIXTURE.id}/services/fixture_service/attach` && method === "POST") {
      serviceState.attachWrites += 1;
      serviceState.attached = true;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ binding: { serviceKey: "fixture_service", state: "active" } }),
      });
    }
    if (p === "/verses/chat/messages") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [] }) });
    }
    if (p.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }
    if (method === "POST" && p === `/verses/${CHANNEL_HUB_FIXTURE.id}/invites`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, invite_url: "https://rora.test/invite/channel-hub" }),
      });
    }
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
  return serviceState;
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
  await expect(page.locator('[data-role="command-panel-section-button"]')).toHaveCount(11);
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

test("channel hub targets edits and keeps invite/setup navigation inside the panel", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { currentContract: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/verse/${CHANNEL_HUB_FIXTURE.slug}/feed`);
  await waitForAppReady(page, ".rora-cmd-launcher__button");
  await page.locator(".rora-cmd-launcher__button").click();

  const panel = page.locator('[data-role="command-panel"]').first();
  const terminal = panel.locator('[data-role="command-panel-input"]');

  // `#` lookup must index the whole Verse, including a channel in a room that
  // is not active on this feed route.
  await terminal.fill("#que");
  const questionsCommand = panel.locator(
    '[data-role="command-panel-item"][data-command-id="nav:channel:2012"]',
  );
  await expect(questionsCommand).toBeVisible();
  await terminal.press("Tab");
  await expect(terminal).toHaveValue("#questions");
  await expect(page).toHaveURL(new RegExp(`/verse/${CHANNEL_HUB_FIXTURE.slug}/feed/?$`));
  await expect(panel).toBeVisible();
  await terminal.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/verse/${CHANNEL_HUB_FIXTURE.slug}/messages/?$`));
  await expect(panel).toHaveCount(0);

  // The selected target must survive the panel closing. Before the fix,
  // CLOSE_OVERLAY merged the stale feed-route state back over channel 2012.
  await page.locator(".rora-cmd-launcher__button").click();
  await expect(panel).toBeVisible();

  await terminal.fill("edit room");
  await panel.locator('[data-role="command-panel-item"][data-command-id="owner:edit-room"]').click();
  await expect(panel.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "recipe");
  await expect(page.locator('[data-role="action-sheet"][data-sheet="editRoom"]')).toHaveCount(0);

  const editRoom = panel.locator('[data-role="control-surface"][data-command-id="owner:edit-room"]');
  await expect(editRoom.locator('[data-role="control-surface-subject-picker"]')).toContainText("Room to edit");
  const roomPicker = editRoom.locator('[data-role="control-surface-subject-select"]');
  await expect(roomPicker).toBeVisible();
  await expect(roomPicker.locator("option")).toHaveCount(4);
  await expect(roomPicker).toHaveValue("1001");
  await expect(editRoom.locator('[data-field="name"] input')).toHaveValue("Community");
  await editRoom.locator('[data-field="topic"] input').fill("A clearer room topic");
  const roomWrite = page.waitForRequest((request) => (
    request.method() === "PATCH"
      && new URL(request.url()).pathname === `/verses/${CHANNEL_HUB_FIXTURE.id}/rooms/1001`
  ));
  await editRoom.locator('[data-role="control-surface-submit"]').click();
  expect((await roomWrite).postDataJSON()).toMatchObject({
    name: "Community",
    topic: "A clearer room topic",
  });
  await expect(editRoom.locator('[data-role="control-surface-submit"]')).toHaveText("Save");
  await expect(editRoom.locator('[data-role="control-surface-receipt"]')).toContainText("applied");

  const editChannel = panel.locator('[data-role="control-surface"][data-command-id="owner:edit-channel"]');
  await expect(editChannel.locator('[data-role="control-surface-subject-picker"]')).toContainText("Channel to edit");
  const channelPicker = editChannel.locator('[data-role="control-surface-subject-select"]');
  await expect(channelPicker).toBeVisible();
  await expect(channelPicker.locator("option")).toHaveCount(8);
  await expect(channelPicker.locator('option[value="2012"]')).toHaveText("Community / questions");
  await expect(channelPicker).toHaveValue("2012");
  await expect(editChannel.locator('[data-field="name"] input')).toHaveValue("questions");
  await editChannel.locator('[data-field="topic"] input').fill("Ask the Verse here");
  const channelWrite = page.waitForRequest((request) => (
    request.method() === "PATCH"
      && new URL(request.url()).pathname === `/verses/${CHANNEL_HUB_FIXTURE.id}/channels/2012`
  ));
  await editChannel.locator('[data-role="control-surface-submit"]').click();
  expect((await channelWrite).postDataJSON()).toMatchObject({
    name: "questions",
    topic: "Ask the Verse here",
    write_policy: "members",
    read_policy: "members",
    posting_mode: "free",
  });
  await expect(editChannel.locator('[data-role="control-surface-submit"]')).toHaveText("Save");
  await expect(editChannel.locator('[data-role="control-surface-receipt"]')).toContainText("applied");

  await panel.locator('[data-role="command-panel-section-button"][data-section="setup"]').click();
  const continueSetup = panel.locator('[data-command-id="runtime:setup-progress"]');
  await expect(continueSetup).toBeVisible();
  await continueSetup.click();
  await expect(panel.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "setup");
  await expect(page.locator(".v-overlay-panel--command-panel")).toHaveCount(1);
  const inviteTask = panel.locator('[data-role="command-panel-setup"] li').filter({ hasText: "Copy invite" });
  await inviteTask.getByRole("button", { name: "Open" }).click();
  await expect(panel.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "members");
  const inviteSurface = panel.locator('[data-role="control-surface"][data-command-id="comms:invite"]');
  await expect(inviteSurface).toBeVisible();
  await expect(page.locator('[data-role="action-sheet"][data-sheet="invite"]')).toHaveCount(0);
  await expect(page.locator(".v-overlay-panel--command-panel")).toHaveCount(1);
  const inviteWrite = page.waitForRequest((request) => (
    request.method() === "POST"
      && new URL(request.url()).pathname === `/verses/${CHANNEL_HUB_FIXTURE.id}/invites`
  ));
  const inviteResponse = page.waitForResponse((response) => (
    response.request().method() === "POST"
      && new URL(response.url()).pathname === `/verses/${CHANNEL_HUB_FIXTURE.id}/invites`
  ));
  await inviteSurface.locator('[data-role="control-surface-submit"]').click();
  expect((await inviteWrite).postDataJSON()).toEqual({ expires_in_days: 7 });
  expect(await (await inviteResponse).json()).toMatchObject({
    invite_url: "https://rora.test/invite/channel-hub",
  });
  await expect(inviteSurface.locator('[data-role="control-surface-shown-value"]')).toHaveValue(
    "https://rora.test/invite/channel-hub",
  );
});

test("service attachment is explicitly confirmed inside the command panel", async ({ page }) => {
  await mockAuthenticatedApi(page);
  const serviceState = await mockChannelHub(page, { currentContract: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/verse/${CHANNEL_HUB_FIXTURE.slug}/feed`);
  await waitForAppReady(page, ".rora-cmd-launcher__button");
  await page.locator(".rora-cmd-launcher__button").click();

  const panel = page.locator('[data-role="command-panel"]').first();
  await panel.locator('[data-role="command-panel-section-button"][data-section="moderation"]').click();
  const attach = panel.locator(
    '[data-role="service-lifecycle-action"][data-action="attach"]',
  );
  await expect(attach).toHaveAttribute("data-tone", "write");
  await attach.click();

  const confirmation = panel.locator(
    '[data-role="command-panel-confirm"][data-action="service.attach"]',
  );
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toHaveAttribute("data-presentation", "consent");
  await expect(confirmation.locator('[data-role="command-panel-confirm-dialog"]')).toHaveAttribute("role", "dialog");
  await expect(confirmation.locator('.v-command-panel-confirm-glyph')).toHaveAttribute("data-icon", "connection");
  await expect(confirmation.locator('[data-role="command-panel-confirm-cancel"]')).toHaveText("Not now");
  await expect(confirmation.locator('[data-role="command-panel-confirm-accept"]')).toHaveText("Connect service");
  await expect(confirmation).toContainText("Activity events and Computed history");
  await expect(confirmation).toContainText("Pause or disconnect");
  await expect(confirmation).not.toContainText("Attach");
  await stabilizeForScreenshot(page);
  await confirmation.screenshot({ path: await shot("command-panel-service-connect-confirmation.png") });
  expect(serviceState.attachWrites).toBe(0);
  await confirmation.locator('[data-role="command-panel-confirm-accept"]').click();

  await expect.poll(() => serviceState.attachWrites).toBe(1);
  await expect(panel.locator('[data-role="attached-service"][data-service-key="fixture_service"]')).toBeVisible();
  await expect(panel.locator('[data-role="attached-service-state"]')).toHaveText("active");
  await expect(panel).toBeVisible();
});

for (const target of [
  { name: "phone", width: 390, height: 844, horizontalNav: true },
  { name: "tablet", width: 834, height: 1112, horizontalNav: false },
]) {
  test(`command panel keeps desktop visual and behavior contracts on ${target.name}`, async ({ page }) => {
    await mockAuthenticatedApi(page);
    const serviceState = await mockChannelHub(page, { currentContract: true });

    await page.setViewportSize({ width: target.width, height: target.height });
    await page.goto(`/verse/${CHANNEL_HUB_FIXTURE.slug}/feed`);
    await waitForAppReady(page, ".rora-cmd-launcher__button");
    await page.locator(".rora-cmd-launcher__button").click();

    const overlay = page.locator(".v-overlay-panel--command-panel").first();
    const panel = overlay.locator('[data-role="command-panel"]');
    const nav = panel.locator('[data-role="command-panel-section-nav"]');
    const content = panel.locator('[data-role="command-panel-section-content"]');
    const terminal = panel.locator('[data-role="command-panel-input"]');

    await expect(panel).toBeVisible();
    await expect(terminal).toBeVisible();
    await expect(panel.locator('[data-role="command-panel-exit-verse"]')).toBeVisible();
    await expect(panel.locator('[data-role="command-panel-close"]')).toBeVisible();

    const overlayBox = await overlay.boundingBox();
    const panelBox = await panel.boundingBox();
    expect(overlayBox).not.toBeNull();
    expect(panelBox).not.toBeNull();
    expect(Math.abs(panelBox!.width - overlayBox!.width), "panel must fill the responsive plate width").toBeLessThanOrEqual(2);
    expect(Math.abs(panelBox!.height - overlayBox!.height), "panel must fill the responsive plate height").toBeLessThanOrEqual(2);

    const geometry = await panel.evaluate((element) => {
      const panelRect = element.getBoundingClientRect();
      const contentElement = element.querySelector('[data-role="command-panel-section-content"]');
      const navElement = element.querySelector('[data-role="command-panel-section-nav"]');
      const contentStyle = contentElement ? getComputedStyle(contentElement) : null;
      const navStyle = navElement ? getComputedStyle(navElement) : null;
      const panelStyle = getComputedStyle(element);
      const headingElement = element.querySelector('[data-role="command-panel-section-heading"]');
      const headingStyle = headingElement ? getComputedStyle(headingElement) : null;
      return {
        panel: { left: panelRect.left, right: panelRect.right, top: panelRect.top, bottom: panelRect.bottom },
        viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
        panelOverflow: element.scrollWidth - element.clientWidth,
        contentInset: contentStyle ? [
          contentStyle.paddingTop,
          contentStyle.paddingRight,
          contentStyle.paddingBottom,
          contentStyle.paddingLeft,
        ] : [],
        bodySize: panelStyle.getPropertyValue("--cmd-body-size").trim(),
        titleSize: panelStyle.getPropertyValue("--cmd-title-size").trim(),
        titlePixels: headingStyle?.fontSize || "",
        bodyPixels: contentStyle?.fontSize || "",
        bodyFont: panelStyle.getPropertyValue("--cmd-font-body").trim(),
        titleFont: panelStyle.getPropertyValue("--cmd-font-title").trim(),
        navDisplay: navStyle?.display || "",
        navOverflowX: navStyle?.overflowX || "",
      };
    });

    expect(geometry.panel.left).toBeGreaterThanOrEqual(-1);
    expect(geometry.panel.right).toBeLessThanOrEqual(geometry.viewport.width + 1);
    expect(geometry.panel.top).toBeGreaterThanOrEqual(-1);
    expect(geometry.panel.bottom).toBeLessThanOrEqual(geometry.viewport.height + 1);
    expect(geometry.panelOverflow).toBeLessThanOrEqual(1);
    expect(geometry.contentInset).toEqual(["18px", "18px", "18px", "18px"]);
    expect(geometry.bodySize).toBe("0.875rem");
    expect(geometry.titleSize).toBe("calc(0.875rem + 0.875rem)");
    expect(parseFloat(geometry.titlePixels)).toBe(2 * parseFloat(geometry.bodyPixels));
    expect(geometry.titleFont).not.toBe(geometry.bodyFont);
    expect(geometry.navDisplay).toBe(target.horizontalNav ? "flex" : "block");
    expect(geometry.navOverflowX).toBe(target.horizontalNav ? "auto" : "auto");

    const sectionButtons = panel.locator('[data-role="command-panel-section-button"]');
    const sectionKeys = await sectionButtons.evaluateAll((buttons) => (
      buttons.map((button) => button.getAttribute("data-section")).filter(Boolean)
    ));
    expect(sectionKeys.length).toBeGreaterThanOrEqual(10);

    const sectionOverflow: Record<string, number> = {};
    for (const section of sectionKeys) {
      const exactButton = panel.locator(
        `[data-role="command-panel-section-button"][data-section="${section}"]`,
      );
      await exactButton.scrollIntoViewIfNeeded();
      await exactButton.click();
      await expect(content).toHaveAttribute("data-section", section);
      sectionOverflow[section] = await content.evaluate((element) => element.scrollWidth - element.clientWidth);
      expect(sectionOverflow[section], `${section} must not add an outer horizontal scroller`).toBeLessThanOrEqual(1);
    }

    await panel.locator('[data-role="command-panel-section-button"][data-section="insights"]').click();
    await expect(panel.locator('[data-role="telemetry-history"]')).toBeVisible();
    await content.evaluate((element) => { element.scrollTop = 0; });
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: await shot(`command-panel-insights-${target.name}.png`), fullPage: false });

    await panel.locator('[data-role="command-panel-section-button"][data-section="analytics"]').click();
    await expect(panel.locator('[data-role="analytics-totals"]')).toBeVisible();
    await expect(panel.locator('[data-role="analytics-metric-breakdown"]')).toBeVisible();
    const totalCardWidths = await panel.locator(
      '[data-role="analytics-totals"] [data-role="verse-stats-row"]',
    ).evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().width));
    expect(Math.min(...totalCardWidths), "responsive metric cards must remain readable").toBeGreaterThanOrEqual(130);
    expect(
      totalCardWidths.at(-1)!,
      "an odd final metric must fill its row instead of leaving a half-line",
    ).toBeGreaterThanOrEqual(totalCardWidths[0] * 1.8);
    await content.evaluate((element) => { element.scrollTop = 0; });
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: await shot(`command-panel-analytics-${target.name}.png`), fullPage: false });

    await panel.locator('[data-role="command-panel-section-button"][data-section="diagnostics"]').click();
    await expect(panel.locator('[data-role="health-diagnostics"]')).toBeVisible();
    const diagnosticHeaderIsClear = await panel.evaluate((element) => {
      const heading = element.querySelector('[data-role="command-panel-section-heading"]');
      const actions = element.querySelector('.v-command-panel-section-actions');
      if (!heading || !actions) return false;
      const headingRect = heading.getBoundingClientRect();
      const actionsRect = actions.getBoundingClientRect();
      return actionsRect.top >= headingRect.bottom || actionsRect.right <= headingRect.left || actionsRect.left >= headingRect.right;
    });
    expect(diagnosticHeaderIsClear, "responsive history controls must not overlap the section title").toBe(true);
    await content.evaluate((element) => { element.scrollTop = 0; });
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: await shot(`command-panel-diagnostics-${target.name}.png`), fullPage: false });

    await panel.locator('[data-role="command-panel-section-button"][data-section="overview"]').click();
    await expect(content).toHaveAttribute("data-section", "overview");
    await content.evaluate((element) => { element.scrollTop = 0; });
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: await shot(`command-panel-admin-${target.name}-overview.png`),
      fullPage: false,
    });

    // The same terminal completion and deep-link execution path must work at
    // every size. Tab fills the selected channel; Enter performs the route.
    await terminal.fill("#que");
    await expect(panel.locator('[data-command-id="nav:channel:2012"]')).toBeVisible();
    await terminal.press("Tab");
    await expect(terminal).toHaveValue("#questions");
    await terminal.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/verse/${CHANNEL_HUB_FIXTURE.slug}/messages/?$`));
    await expect(panel).toHaveCount(0);

    await page.locator(".rora-cmd-launcher__button").click();
    await expect(panel).toBeVisible();

    // Declarative edit surfaces keep their select-based target choice on
    // touch layouts; there is no viewport-specific typing path.
    await terminal.fill("edit room");
    await panel.locator('[data-command-id="owner:edit-room"]').click();
    const roomPicker = panel.locator(
      '[data-role="control-surface"][data-command-id="owner:edit-room"] '
        + '[data-role="control-surface-subject-select"]',
    );
    const channelPicker = panel.locator(
      '[data-role="control-surface"][data-command-id="owner:edit-channel"] '
        + '[data-role="control-surface-subject-select"]',
    );
    await expect(roomPicker).toBeVisible();
    await expect(channelPicker).toBeVisible();
    await expect(roomPicker.locator("option")).toHaveCount(4);
    await expect(channelPicker.locator("option")).toHaveCount(8);
    const pickerPalette = await roomPicker.evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, color: style.color, scheme: style.colorScheme };
    });
    expect(pickerPalette.background).toBe("rgb(5, 5, 5)");
    expect(pickerPalette.color).toBe("rgb(255, 255, 255)");
    expect(pickerPalette.scheme).toBe("dark");

    // Setup invite stays inside the Command Panel at both responsive sizes.
    await panel.locator('[data-role="command-panel-section-button"][data-section="setup"]').click();
    const inviteTask = panel.locator('[data-role="command-panel-setup"] li').filter({ hasText: "Copy invite" });
    await inviteTask.getByRole("button", { name: "Open" }).click();
    await expect(content).toHaveAttribute("data-section", "members");
    await expect(panel.locator('[data-role="control-surface"][data-command-id="comms:invite"]')).toBeVisible();
    await expect(page.locator('[data-role="action-sheet"][data-sheet="invite"]')).toHaveCount(0);

    // Service consent remains a calm internal modal, contained by the same
    // responsive panel and unable to write before the owner accepts.
    await panel.locator('[data-role="command-panel-section-button"][data-section="moderation"]').click();
    await panel.locator('[data-role="service-lifecycle-action"][data-action="attach"]').click();
    const confirmation = panel.locator(
      '[data-role="command-panel-confirm"][data-action="service.attach"]',
    );
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toHaveAttribute("data-presentation", "consent");
    await expect(confirmation.locator('[data-role="command-panel-confirm-dialog"]')).toHaveAttribute("role", "dialog");
    expect(serviceState.attachWrites).toBe(0);
    const contained = await confirmation.evaluate((scrim) => {
      const dialog = scrim.querySelector('[data-role="command-panel-confirm-dialog"]');
      const panelElement = scrim.closest('[data-role="command-panel"]');
      if (!dialog || !panelElement) return false;
      const dialogRect = dialog.getBoundingClientRect();
      const panelRect = panelElement.getBoundingClientRect();
      return dialogRect.left >= panelRect.left
        && dialogRect.right <= panelRect.right
        && dialogRect.top >= panelRect.top
        && dialogRect.bottom <= panelRect.bottom;
    });
    expect(contained).toBe(true);
    await stabilizeForScreenshot(page);
    await page.screenshot({
      path: await shot(`command-panel-service-consent-${target.name}.png`),
      fullPage: false,
    });
    await confirmation.locator('[data-role="command-panel-confirm-cancel"]').click();
    await expect(confirmation).toHaveCount(0);
    expect(serviceState.attachWrites).toBe(0);
  });
}
