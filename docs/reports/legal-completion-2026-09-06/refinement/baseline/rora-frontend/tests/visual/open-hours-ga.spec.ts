// Hybrid Club Phase 6 — Open Hours GA browser proof.
//
// Route-level render proof for the real app shell and real hybridClubLounge
// block in Open Hours broadcast-mode configuration. Network reads/writes are
// MOCKED here; live DB proof is covered by scripts/probes/openHoursGALiveProof.mjs.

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
const SCREENSHOT_DIR = path.resolve(__dirname, "../../test-results/recipe-era/self-verse-recipe-construction");

const VERSE_ID = 506;
const CADENCE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6";
const RITUAL_PROMPT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6";
const CLOSED_PROMPT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddd06";
const RESPONSE_ID = "cccccccc-cccc-4ccc-8ccc-ccccccccccc6";
const FEATURE_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee6";

const CLOSES_AT = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
const OPENS_AT = new Date(Date.now() - 1 * 3600 * 1000).toISOString();
const CLOSED_AT = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

function openHoursPayload() {
  const cfg = {
    name: "Open Hours",
    slug: "open-hours-ga-proof",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "open_hours",
    mode: "broadcast",
    hero: { type: "palette", value: "#9aa6f5" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`Open Hours compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const SUPPORT_STATE = {
  cadence: { state: "active", activeCadenceCount: 1, label: "Active cadence drives the rituals" },
  scheduler: { state: "callable", deployed: "unknown", label: "Scheduler is callable; recurring deployment not confirmed" },
  prompt: { state: "enabled", label: "Ritual responses use the Prompt Engine" },
  reminders: { state: "deferred", label: "Reminder delivery remains deferred; payload events are recorded" },
  schedule: { state: "known", nextRitualAt: CLOSES_AT, label: "A ritual is live now" },
  openHoursArchive: { state: "enabled", label: "1 archived ritual from live prompts" },
  openHoursStreaks: { state: "enabled", label: "Streaks compute from real responses" },
  featuredResponse: { state: "enabled", label: "Featured responses are active" },
  broadcast: { state: "sampled", label: "Broadcast mode samples response streams" },
};

function weekEntries() {
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(Date.now() + i * 86400000);
    out.push({
      cadenceId: CADENCE_ID,
      date: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
      weekday: d.getUTCDay(),
      label: "Three words for today.",
      opensAt: i === 0 ? OPENS_AT : new Date(d.getTime() + 18 * 3600 * 1000).toISOString(),
      closesAt: i === 0 ? CLOSES_AT : new Date(d.getTime() + 22 * 3600 * 1000).toISOString(),
      status: i === 0 ? "live" : "upcoming",
      scheduled: true,
      promptId: i === 0 ? RITUAL_PROMPT_ID : null,
      responseCount: i === 0 ? 9 : null,
    });
  }
  return out;
}

const FEATURED_RESPONSE = {
  id: FEATURE_ID,
  responseId: RESPONSE_ID,
  promptId: RITUAL_PROMPT_ID,
  cadenceId: CADENCE_ID,
  text: "renew, gather, rest",
  value: { text: "renew, gather, rest" },
  subaccountId: 9002,
  featuredAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
  featuredBy: 9001,
  note: "Host featured",
  promptText: "Three words for today.",
};

const OPEN_HOURS_TODAY = {
  ok: true,
  recipeKey: "open_hours",
  recipeInstanceId: "ri-open-hours-ga",
  viewer: { subaccountId: 9001, role: "owner", isMember: true, canManageCadence: true, canRespond: true },
  cadence: {
    id: CADENCE_ID,
    name: "Daily Ritual",
    status: "active",
    recurrenceKind: "daily",
    timezone: "UTC",
    openTime: "18:00",
    daysOfWeek: [],
    durationMinutes: 240,
    promptTemplateText: "Three words for today.",
    responseShape: "word",
    nextRunAt: new Date(Date.now() + 20 * 3600 * 1000).toISOString(),
    lastRunAt: OPENS_AT,
    skippedUntil: null,
  },
  liveRitual: {
    promptId: RITUAL_PROMPT_ID,
    cadenceId: CADENCE_ID,
    text: "Three words for today.",
    responseShape: "word",
    responseOptions: [],
    status: "live",
    opensAt: OPENS_AT,
    closesAt: CLOSES_AT,
    responseCount: 9,
  },
  countdown: { open: true, remainingMs: 3 * 3600 * 1000, label: "closes in 3h", closesAt: CLOSES_AT },
  thisWeek: weekEntries(),
  timezone: "UTC",
  analytics: { activeCadenceCount: 1, liveRitualCount: 1, closedRitualCount: 1, nextRitualAt: CLOSES_AT, ritualResponseCount: 9, ritualResponderCount: 9, dueCadenceCount: 0 },
  supportState: SUPPORT_STATE,
  archive: {
    items: [{
      promptId: CLOSED_PROMPT_ID,
      cadenceId: CADENCE_ID,
      ritualText: "What did the room notice yesterday?",
      openedAt: new Date(Date.now() - 28 * 3600 * 1000).toISOString(),
      closedAt: CLOSED_AT,
      status: "closed",
      responseCount: 7,
      responderCount: 7,
      featuredResponse: { ...FEATURED_RESPONSE, promptId: CLOSED_PROMPT_ID, promptText: "What did the room notice yesterday?" },
      responseSample: {
        mode: "broadcast",
        sampled: true,
        displayedCount: 5,
        totalCount: 7,
        responses: [
          { id: "a1", text: "soft focus", value: { text: "soft focus" } },
          { id: "a2", text: "a useful pause", value: { text: "a useful pause" } },
          { id: "a3", text: "better notes", value: { text: "better notes" } },
        ],
      },
      navTarget: "/verse/open-hours-ga-proof/feed?surface=archive&prompt=closed",
    }],
    count: 1,
    source: "closed_cadence_prompts",
    empty: false,
  },
  streak: {
    currentStreak: 3,
    longestStreak: 5,
    lastParticipatedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    recurrenceKind: "daily",
    state: "active",
    label: "3 rituals in rhythm",
    punitive: false,
  },
  featuredResponse: FEATURED_RESPONSE,
  responseSampling: {
    mode: "broadcast",
    sampled: true,
    displayedCount: 5,
    totalCount: 9,
    responses: [
      { id: RESPONSE_ID, text: "renew, gather, rest", value: { text: "renew, gather, rest" } },
      { id: "r2", text: "quiet, steady morning", value: { text: "quiet, steady morning" } },
      { id: "r3", text: "bring tea", value: { text: "bring tea" } },
      { id: "r4", text: "try again", value: { text: "try again" } },
      { id: "r5", text: "small spark", value: { text: "small spark" } },
    ],
  },
  gaAvailability: { featuredResponses: true, streaks: true },
  setup: {
    cadenceSetComplete: true,
    firstRitualComplete: true,
    inviteFirstOpenHourComplete: true,
    archiveStartedComplete: true,
    streakStartedComplete: true,
    featuredResponseComplete: true,
  },
};

const PROMPT_LOUNGE = {
  ok: true,
  recipeKey: "open_hours",
  viewer: { canManage: true, canRespond: true, subaccountId: 9001 },
  livePrompt: {
    id: RITUAL_PROMPT_ID,
    text: "Three words for today.",
    responseShape: "word",
    responseOptions: [],
    status: "live",
  },
  viewerResponse: null,
  recentResponses: [
    { id: RESPONSE_ID, value: { text: "renew, gather, rest" }, isOwn: false },
    { id: "r2", value: { text: "quiet, steady morning" }, isOwn: false },
  ],
  reactions: { [RESPONSE_ID]: { count: 2, viewerReacted: false } },
  responseCount: 9,
  setup: { firstPromptComplete: true },
};

async function mockOpenHoursGAApi(page: Page) {
  const { cfg, payload } = openHoursPayload();

  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const pathName = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!pathName.startsWith("/verses/")) return route.continue();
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
            id: VERSE_ID, verse_id: VERSE_ID, slug: cfg.slug, name: cfg.name,
            owner_user_id: 1001, member_count: 9, template_key: "aesthetic_club",
            builder_config: cfg, manifest: payload.manifest, routes: payload.routes,
          },
          subAcc: {
            id: 9001, user_id: 1001, verse_id: VERSE_ID, versetype: "aesthetic_club", username: "visual_user",
            profiledata: { username: "visual_user", displayName: "Visual User", name: "Visual User" },
            membership: { role: "owner", status: "active" },
          },
        }),
      });
    }
    if (pathName === `/verses/${VERSE_ID}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    }
    if (pathName === `/verses/${VERSE_ID}/open-hours/today`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(OPEN_HOURS_TODAY) });
    }
    if (pathName === `/verses/${VERSE_ID}/prompts/lounge`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PROMPT_LOUNGE) });
    }
    if (pathName === `/verses/${VERSE_ID}/hearth/lounge`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, viewer: {}, presence: {}, drops: [], analytics: {}, setup: {} }) });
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

test("Open Hours GA renders Today, Archive, rhythm, featured response, broadcast sampling, host controls, and support state", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockOpenHoursGAApi(page);

  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto("/verse/open-hours-ga-proof/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await expect(page.locator('[data-role="ritual"]')).toContainText("Today");
  await expect(page.locator(".v-hc-countdown[data-state='live']")).toBeVisible();
  await expect(page.locator('.v-hc-prompt-card[data-state="live"]')).toContainText("Three words for today.");
  await expect(page.locator('[data-role="this-week"]')).toContainText("This week");
  await expect(page.locator('[data-role="archive"]')).toContainText("Archive");
  await expect(page.locator('[data-role="archive"]')).toContainText("What did the room notice yesterday?");
  await expect(page.locator('[data-role="streak-state"]')).toContainText("3");
  await expect(page.locator('[data-role="featured-response"]')).toContainText("renew, gather, rest");
  await expect(page.locator('[data-role="broadcast-sampling"]')).toContainText("5/9");
  await expect(page.locator('[data-role="cadence-controls"]')).toContainText("Start now");
  await expect(page.locator('[data-role="support-state"]').last()).toContainText("Reminder delivery remains deferred");
  await expect(page.locator('[data-role="channel-rail"]')).toHaveCount(0);
  await expect(page.locator('[data-role="channel-list"]')).toHaveCount(0);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await screenshotPath("phase-06-open-hours-ga-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 834, height: 1112 });
  await page.reload();
  await waitForAppReady(page, '[data-role="ritual"]');
  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await expect(page.locator('[data-role="archive"]')).toBeVisible();
  await expect(page.locator('[data-role="streak-state"]')).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await screenshotPath("phase-06-open-hours-ga-tablet.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await waitForAppReady(page, '[data-role="ritual"]');
  await expect(page.locator(".rora-cmd-launcher__button")).toBeVisible();
  await expect(page.locator(".v-hc-countdown")).toBeVisible();
  await expect(page.locator('[data-role="this-week"]')).toBeVisible();
  await expect(page.locator('[data-role="archive"]')).toBeVisible();
  await expect(page.locator('[data-role="cadence-controls"]')).toBeVisible();
  await expect(page.locator('[data-role="channel-rail"]')).toHaveCount(0);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await screenshotPath("phase-06-open-hours-ga-mobile.png"), fullPage: true });
});
