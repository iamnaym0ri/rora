// Hybrid Club Phase 5 — Open Hours Cadence browser proof.
//
// This is Phase 5 in the construction track; it corresponds to blueprint §10
// Phase 4 — Cadence / Scheduler.
//
// A route-level render proof for the real app shell and the real
// hybridClubLounge block in its Open Hours configuration. Network reads are
// MOCKED (the Open Hours Today + Prompt Engine lounge payloads); the live DB
// contract is covered by scripts/probes/openHoursCadenceLiveProof.mjs.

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

const VERSE_ID = 502;
const CADENCE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RITUAL_PROMPT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const RESPONSE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

// A ritual that closes a few hours from "now" so the countdown chip is live.
const CLOSES_AT = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
const OPENS_AT = new Date(Date.now() - 1 * 3600 * 1000).toISOString();

function openHoursPayload() {
  const cfg = {
    name: "Open Hours",
    slug: "open-hours-proof",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "open_hours",
    hero: { type: "palette", value: "#9aa6f5" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`Open Hours compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const SUPPORT_STATE = {
  cadence: { state: "active", activeCadenceCount: 1, label: "Active cadence drives the rituals" },
  scheduler: { state: "callable", deployed: "unknown", label: "Scheduler is callable (runDueCadences); recurring deployment not confirmed" },
  prompt: { state: "enabled", label: "Ritual responses use the Prompt Engine" },
  reminders: { state: "deferred", label: "Reminder payload/event is built; user-facing delivery is deferred to Phase 6" },
  schedule: { state: "known", nextRitualAt: CLOSES_AT, label: "A ritual is live now" },
};

function weekEntries() {
  const tzNow = Date.now();
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(tzNow + i * 86400000);
    out.push({
      cadenceId: CADENCE_ID,
      date: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
      weekday: d.getUTCDay(),
      label: "Three words for today.",
      opensAt: OPENS_AT,
      closesAt: CLOSES_AT,
      status: i === 0 ? "live" : "upcoming",
      scheduled: true,
      promptId: i === 0 ? RITUAL_PROMPT_ID : null,
      responseCount: i === 0 ? 1 : null,
    });
  }
  return out;
}

const OPEN_HOURS_TODAY = {
  ok: true,
  recipeKey: "open_hours",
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
    responseCount: 1,
  },
  countdown: { open: true, remainingMs: 3 * 3600 * 1000, label: "closes in 3h 00m", closesAt: CLOSES_AT },
  thisWeek: weekEntries(),
  timezone: "UTC",
  analytics: { activeCadenceCount: 1, liveRitualCount: 1, closedRitualCount: 0, nextRitualAt: CLOSES_AT, ritualResponseCount: 1, ritualResponderCount: 1, dueCadenceCount: 0 },
  supportState: SUPPORT_STATE,
  setup: { cadenceSetComplete: true, firstRitualComplete: true },
};

// The live ritual IS the live Prompt; PromptCard renders it from /prompts/lounge.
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
  ],
  reactions: { [RESPONSE_ID]: { count: 1, viewerReacted: false } },
  responseCount: 1,
  setup: { firstPromptComplete: true },
};

async function mockOpenHoursApi(page: Page) {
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
            owner_user_id: 1001, member_count: 2, template_key: "aesthetic_club",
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
      // Open Hours doesn't use the Hearth lounge; return an empty-but-ok shape.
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

test("Open Hours renders the live ritual, countdown, This Week strip, and owner cadence controls on desktop and mobile", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockOpenHoursApi(page);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/verse/open-hours-proof/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  // Live Ritual block + Prompt Engine response composer.
  await expect(page.locator('[data-role="ritual"]')).toContainText("Today’s ritual");
  await expect(page.locator('[data-role="ritual"]')).toContainText("Three words for today.");
  // Countdown chip derives from closes_at.
  await expect(page.locator(".v-hc-countdown[data-state='live']")).toBeVisible();
  // Response composer (Prompt Engine) appears.
  await expect(page.locator('.v-hc-prompt-card[data-state="live"]')).toBeVisible();
  // This Week strip.
  await expect(page.locator('[data-role="this-week"]')).toContainText("This week");
  await expect(page.locator(".v-hc-week-day[data-status='live']")).toBeVisible();
  // Owner cadence controls.
  await expect(page.locator('[data-role="cadence-controls"]')).toContainText("cadence");
  await expect(page.locator('[data-role="cadence-controls"]')).toContainText("Start now");
  // No Channel Hub rails / channel list anywhere.
  await expect(page.locator('[data-role="channel-rail"]')).toHaveCount(0);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await screenshotPath("phase-05-open-hours-cadence-desktop.png"), fullPage: true });

  // Mobile stack does not collapse.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await waitForAppReady(page, '[data-role="ritual"]');
  await expect(page.locator('[data-role="ritual"]')).toBeVisible();
  await expect(page.locator('[data-role="this-week"]')).toBeVisible();
  await expect(page.locator(".v-hc-countdown")).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await screenshotPath("phase-05-open-hours-cadence-mobile.png"), fullPage: true });
});
