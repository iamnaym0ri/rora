// Hybrid Club Phase 4 — Hearth GA browser proof.
//
// This is a route-level render proof for the real app shell and the real
// hybridClubLounge block. Network writes are mocked; the live DB contract is
// covered by scripts/probes/hearthGALiveProof.mjs.

import { expect, Page, Route, test } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  mockAuthenticatedApi,
  stabilizeForScreenshot,
  waitForAppReady,
} from "./helpers";

const require = createRequire(import.meta.url);
const { compileVersePayload } = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../../test-results/recipe-era/self-verse-recipe-construction",
);

const VERSE_ID = 501;
const RESPONSE_ID = "11111111-1111-4111-8111-111111111111";
const TRACE_ID = "22222222-2222-4222-8222-222222222222";
const DROP_ID = "33333333-3333-4333-8333-333333333333";
const LINK_DROP_ID = "44444444-4444-4444-8444-444444444444";
const PIN_ID = "55555555-5555-4555-8555-555555555555";

function hearthPayload() {
  const cfg = {
    name: "Ember House",
    slug: "hearth-ga-proof",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "hearth",
    hero: { type: "palette", value: "#e8a24a" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`Hearth compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const SUPPORT_STATE = {
  presence: { state: "enabled", mode: "polling", realtime: false, label: "Presence traces use polling fallback" },
  prompt: { state: "enabled", label: "Live prompt available" },
  ambient: { state: "enabled", label: "Mood row available" },
  trace: { state: "enabled", mode: "polling", label: "Trace stream available via polling" },
  softComposer: { state: "enabled", label: "Soft drops are persisted" },
  pinnedDrop: { state: "enabled", label: "Pinned Drop adapter is available" },
  moderation: { state: "enabled", queueSize: 0, label: "Moderation queue readable" },
  inviteJoin: { state: "enabled", label: "Existing invite/join routes are available" },
};

const SETUP_STATE = {
  firstPromptComplete: true,
  moodSetComplete: true,
  inviteFirstMembersComplete: true,
  pinFocusComplete: true,
  firstDropComplete: true,
  roomActivatedComplete: true,
  inviteCount: 1,
};

const HEARTH_LOUNGE = {
  ok: true,
  viewer: {
    isMember: true,
    role: "owner",
    subaccountId: 9001,
    canManage: true,
    canDrop: true,
    canSetMood: true,
    canLeaveTrace: true,
  },
  ambient: {
    state: {
      kind: "mood",
      label: "slow & golden",
      warmth: 74,
      setAt: "2026-06-16T05:29:00.000Z",
    },
    tokens: {
      "--hc-ambient-accent": "#e8a24a",
      "--hc-ambient-surface": "rgba(232, 162, 74, 0.13)",
      "--hc-ambient-glow": "rgba(232, 162, 74, 0.18)",
    },
  },
  presence: {
    activeMemberCount: 2,
    recentTraces: [
      { id: TRACE_ID, kind: "note", note: "left a candle by the window", isOwn: false, featured: false },
      { id: "66666666-6666-4666-8666-666666666666", kind: "wave", note: null, isOwn: true, featured: false },
    ],
  },
  drops: [
    {
      id: DROP_ID,
      verseId: VERSE_ID,
      subaccountId: 9002,
      kind: "note",
      body: "the room keeps this note warm",
      url: null,
      status: "visible",
      isOwn: false,
      createdAt: "2026-06-16T05:29:04.000Z",
    },
    {
      id: LINK_DROP_ID,
      verseId: VERSE_ID,
      subaccountId: 9002,
      kind: "link",
      body: "a link worth saving for later",
      url: "https://example.com/rora-hearth-ga",
      status: "visible",
      isOwn: false,
      createdAt: "2026-06-16T05:29:06.000Z",
    },
  ],
  pinnedDrop: {
    ok: true,
    pin: {
      id: PIN_ID,
      verseId: VERSE_ID,
      targetType: "hearth_drop",
      targetId: DROP_ID,
      label: "A note worth keeping",
      status: "active",
      createdBy: 9001,
      createdAt: "2026-06-16T05:29:07.000Z",
      targetTypeLabel: "Room drop",
      summary: "the room keeps this note warm",
    },
    target: {
      type: "hearth_drop",
      label: "Room drop",
      summary: "the room keeps this note warm",
      object: {
        id: DROP_ID,
        kind: "note",
        body: "the room keeps this note warm",
        url: null,
        isOwn: false,
      },
    },
    hiddenTarget: false,
  },
  analytics: {
    livePromptCount: 1,
    promptResponseCount: 2,
    promptResponderCount: 2,
    hasMood: true,
    traceCount: 2,
    softDropCount: 2,
    softDropMemberCount: 1,
    pinnedDropPresent: true,
    activeMemberCount: 2,
    moderationQueueSize: 0,
    supportState: SUPPORT_STATE,
  },
  setup: SETUP_STATE,
  supportState: SUPPORT_STATE,
  hostSteward: {
    available: true,
    health: {
      livePrompt: true,
      moodSet: true,
      traceCount: 2,
      responseCount: 2,
      responderCount: 2,
      pinnedDropPresent: true,
      softDropCount: 2,
      activeMemberCount: 2,
      moderationQueueSize: 0,
      lastActivityAt: "2026-06-16T05:29:06.000Z",
    },
    setup: SETUP_STATE,
    supportState: SUPPORT_STATE,
    moderation: { available: true, queueSize: 0, summary: {} },
    invite: { available: true, inviteCount: 1 },
  },
  availability: { drops: true, pins: true, available: true },
};

const PROMPT_LOUNGE = {
  ok: true,
  recipeKey: "hearth",
  viewer: { canManage: true, canRespond: true, subaccountId: 9001 },
  livePrompt: {
    id: "77777777-7777-4777-8777-777777777777",
    text: "What should stay with the room tonight?",
    responseShape: "short_text",
    responseOptions: [],
    status: "live",
  },
  viewerResponse: null,
  recentResponses: [
    { id: RESPONSE_ID, value: { text: "keep the ember low and steady" }, isOwn: false },
  ],
  reactions: {
    [RESPONSE_ID]: { count: 2, viewerReacted: false },
  },
  responseCount: 1,
  setup: { firstPromptComplete: true },
};

async function mockHearthGAApi(page: Page) {
  const { cfg, payload } = hearthPayload();

  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const pathName = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!pathName.startsWith("/verses/")) {
      return route.continue();
    }
    if (pathName.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) });
    }
    if (pathName.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          manifest: payload.manifest,
          verseType: "aesthetic_club",
          verse: {
            id: VERSE_ID,
            verse_id: VERSE_ID,
            slug: cfg.slug,
            name: cfg.name,
            owner_user_id: 1001,
            member_count: 2,
            template_key: "aesthetic_club",
            builder_config: cfg,
            manifest: payload.manifest,
            routes: payload.routes,
          },
          subAcc: {
            id: 9001,
            user_id: 1001,
            verse_id: VERSE_ID,
            versetype: "aesthetic_club",
            username: "visual_user",
            profiledata: { username: "visual_user", displayName: "Visual User", name: "Visual User" },
            membership: { role: "owner", status: "active" },
          },
        }),
      });
    }
    if (pathName === `/verses/${VERSE_ID}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    }
    if (pathName === `/verses/${VERSE_ID}/prompts/lounge`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PROMPT_LOUNGE) });
    }
    if (pathName === `/verses/${VERSE_ID}/hearth/lounge`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(HEARTH_LOUNGE) });
    }
    if (pathName.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }
    if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function screenshotPath(name: string) {
  await fs.promises.mkdir(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

test("Hearth GA renders pinned drop, soft composer, host steward, setup/support on desktop and mobile", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockHearthGAApi(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/verse/hearth-ga-proof/feed");
  await waitForAppReady(page, '[data-role="pinned-drop"]');

  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await expect(page.locator('[data-role="pinned-drop"]')).toContainText("Host pinned");
  await expect(page.locator('[data-role="soft-composer"]')).toContainText("Soft composer");
  await expect(page.locator('[data-role="host-steward"]')).toContainText("Host Steward");
  await expect(page.locator('[data-role="support-state"]')).toContainText("Presence traces use polling fallback");
  await expect(page.locator('[data-role="drop-list"]')).toContainText("the room keeps this note warm");
  await expect(page.locator('[data-role="setup-checklist"]')).toContainText("Drop the first thought");

  const desktopColumns = await page.locator('[data-role="hearth-ga-layout"]').evaluate((el) =>
    getComputedStyle(el).gridTemplateColumns,
  );
  expect(desktopColumns.split(" ").filter(Boolean).length).toBeGreaterThanOrEqual(2);

  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: await screenshotPath("phase-04-hearth-ga-desktop.png"),
    fullPage: true,
  });

  // Tablet — fused two-column room at a narrower width.
  await page.setViewportSize({ width: 834, height: 1112 });
  await page.reload();
  await waitForAppReady(page, '[data-role="pinned-drop"]');
  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: await screenshotPath("phase-04-hearth-ga-tablet.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await waitForAppReady(page, '[data-role="pinned-drop"]');
  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();

  const mobileColumns = await page.locator('[data-role="hearth-ga-layout"]').evaluate((el) =>
    getComputedStyle(el).gridTemplateColumns,
  );
  expect(mobileColumns.split(" ").filter(Boolean).length).toBe(1);
  await expect(page.locator('[data-role="pinned-drop"]')).toBeVisible();
  await expect(page.locator('[data-role="soft-composer"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({
    path: await screenshotPath("phase-04-hearth-ga-mobile.png"),
    fullPage: true,
  });
});
