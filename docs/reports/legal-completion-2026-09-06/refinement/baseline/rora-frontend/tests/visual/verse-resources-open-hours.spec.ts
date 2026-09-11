// VERSE RESOURCES HC-R2 — Open Hours runtime materials visual proof.
//
// Route-level render proof for the real app shell + real hybridClubLounge block
// in Open Hours configuration, with the HC-R2 OpenHoursResourceMaterials shelves
// (recipe-wide `open_hours/main` + active-cadence `open_hours_cadence/<id>`)
// layered on. Network reads/writes are MOCKED; the live DB flow is covered by the
// hybridClubResourceAdaptersContract + the live E2E probe.
//
// Proves: manager materials shelf with cards + the signed/public file note, the
// active-cadence "session materials" shelf, an empty manager attach affordance,
// member read-only, and the mobile layout staying usable.

import { expect, Page, Route, test } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, stabilizeForScreenshot, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const { compileVersePayload } = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOT_DIR = path.resolve(__dirname, "../../../docs/reports/platform-reconstruction");

const VERSE_ID = 707;
const CADENCE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7";
const OPENS_AT = new Date(Date.now() - 3600 * 1000).toISOString();
const CLOSES_AT = new Date(Date.now() + 3 * 3600 * 1000).toISOString();

function openHoursPayload() {
  const cfg = {
    name: "Open Hours", slug: "verse-resources-open-hours", tone: "intimate",
    privacy: "invite_only", archetype: "hybrid_club", recipe: "open_hours",
    mode: "broadcast", hero: { type: "palette", value: "#9aa6f5" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`Open Hours compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const OPEN_HOURS_TODAY = {
  ok: true, recipeKey: "open_hours", recipeInstanceId: "ri-oh-res",
  viewer: { subaccountId: 9001, role: "owner", isMember: true, canManageCadence: true, canRespond: true },
  cadence: {
    id: CADENCE_ID, name: "Daily Ritual", status: "active", recurrenceKind: "daily",
    timezone: "UTC", openTime: "18:00", daysOfWeek: [], durationMinutes: 240,
    promptTemplateText: "Three words for today.", responseShape: "word",
    nextRunAt: new Date(Date.now() + 20 * 3600 * 1000).toISOString(), lastRunAt: OPENS_AT, skippedUntil: null,
  },
  liveRitual: {
    promptId: "bbbb", cadenceId: CADENCE_ID, text: "Three words for today.", responseShape: "word",
    responseOptions: [], status: "live", opensAt: OPENS_AT, closesAt: CLOSES_AT, responseCount: 4,
  },
  countdown: { open: true, remainingMs: 3 * 3600 * 1000, label: "closes in 3h", closesAt: CLOSES_AT },
  thisWeek: [], timezone: "UTC",
  analytics: { activeCadenceCount: 1, liveRitualCount: 1 },
  supportState: {},
  archive: { items: [], count: 0, source: "closed_cadence_prompts", empty: true },
  streak: { currentStreak: 2, state: "active", recurrenceKind: "daily", label: "2 rituals in rhythm" },
  featuredResponse: null, responseSampling: null,
  setup: { cadenceSetComplete: true, firstRitualComplete: true },
};

const PROMPT_LOUNGE = {
  ok: true, recipeKey: "open_hours",
  viewer: { canManage: true, canRespond: true, subaccountId: 9001 },
  livePrompt: { id: "bbbb", text: "Three words for today.", responseShape: "word", responseOptions: [], status: "live" },
  viewerResponse: null, recentResponses: [], reactions: {}, responseCount: 4, setup: { firstPromptComplete: true },
};

// Reusable materials shelf items: a link, a text note, and a members-only PDF
// stored privately (NO publicUrl shaped → must open via signed access).
function materials(scopeType: string, scopeId: string) {
  return [
    {
      link: { id: `${scopeId}-lk-link`, resourceId: "res-link", scopeType, scopeId },
      resource: { id: "res-link", resourceType: "link", title: "Ritual prep notes", url: "https://docs.rora.test/prep", description: "How to run today's ritual.", visibility: "members", status: "active", moderationStatus: "clean" },
    },
    {
      link: { id: `${scopeId}-lk-text`, resourceId: "res-text", scopeType, scopeId, note: "Read before opening." },
      resource: { id: "res-text", resourceType: "text", title: "Host script", description: "Welcome, set the tone, invite three words.", metadata: { body: "Welcome, set the tone, invite three words." }, visibility: "members", status: "active", moderationStatus: "clean" },
    },
    {
      link: { id: `${scopeId}-lk-pdf`, resourceId: "res-private", scopeType, scopeId },
      resource: {
        id: "res-private", resourceType: "pdf", title: "Members handbook", description: "Members-only (signed access).", visibility: "members", status: "active", moderationStatus: "clean",
        storage: { bucket: "rora-resource-private", objectKey: "verse/707/resources/handbook.pdf", publicUrl: null, accessMode: "private", isPrivate: true, mimeType: "application/pdf", sizeBytes: 88231, originalFilename: "handbook.pdf", publicSafe: false },
      },
    },
  ];
}

const LIBRARY = [
  ...materials("open_hours", "main").map((e) => e.resource),
  { id: "res-extra", resourceType: "link", title: "Style guide", description: "Brand + tone.", url: "https://docs.rora.test/style", visibility: "members", status: "active", moderationStatus: "clean" },
];

async function mockApi(page: Page, { role = "owner", stocked = true }: { role?: string; stocked?: boolean } = {}) {
  const { cfg, payload } = openHoursPayload();
  const canManage = role !== "member";

  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();

    if (p.includes("/verses/resolve/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) });
    if (p.includes("/verses/enter/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
        manifest: payload.manifest, verseType: "aesthetic_club",
        verse: { id: VERSE_ID, verse_id: VERSE_ID, slug: cfg.slug, name: cfg.name, owner_user_id: 1001, member_count: 5, template_key: "aesthetic_club", builder_config: cfg, manifest: payload.manifest, routes: payload.routes },
        subAcc: { id: role === "member" ? 9002 : 9001, user_id: role === "member" ? 1002 : 1001, verse_id: VERSE_ID, versetype: "aesthetic_club", username: role === "member" ? "member_user" : "visual_user", profiledata: { username: role === "member" ? "member_user" : "visual_user", displayName: role === "member" ? "Member User" : "Visual User", name: role === "member" ? "Member User" : "Visual User" }, membership: { role, status: "active" } },
      }) });
    }
    if (p === `/verses/${VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    if (p === `/verses/${VERSE_ID}/open-hours/today`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...OPEN_HOURS_TODAY, viewer: { ...OPEN_HOURS_TODAY.viewer, role, canManageCadence: canManage } }) });
    if (p === `/verses/${VERSE_ID}/prompts/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PROMPT_LOUNGE) });
    if (p === `/verses/${VERSE_ID}/hearth/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, viewer: {}, presence: {}, drops: [], analytics: {}, setup: {} }) });

    // ── HC-R2 resource endpoints ──────────────────────────────────────────────
    if (p === `/verses/${VERSE_ID}/open-hours/resources`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, scope: { scopeType: "open_hours", scopeId: "main" }, items: stocked ? materials("open_hours", "main") : [] }) });
    }
    if (p === `/verses/${VERSE_ID}/open-hours/cadences/${CADENCE_ID}/resources`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, scope: { scopeType: "open_hours_cadence", scopeId: CADENCE_ID }, items: stocked ? materials("open_hours_cadence", CADENCE_ID) : [] }) });
    }
    if (p === `/verses/${VERSE_ID}/resources` && method === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: LIBRARY, viewer: { role, isMember: true, canManage, canCreate: canManage } }) });
    }
    if (/\/resources\/[^/]+\/access$/.test(p)) {
      const isPrivate = /res-private/.test(p);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { mode: isPrivate ? "private" : "public", url: isPrivate ? "https://signed.rora.test/handbook.pdf?token=demo&exp=120" : "https://cdn.rora.test/welcome.pdf", expiresInSeconds: isPrivate ? 120 : null, mimeType: "application/pdf", originalFilename: "handbook.pdf" } }) });
    }
    if (/\/resources\/[^/]+\/links(\/[^/]+)?$/.test(p) || /\/cadences\/[^/]+\/resources\/[^/]+\/links$/.test(p)) {
      if (method === "DELETE") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, removed: 1 }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, link: { id: "lk-created", scopeType: "open_hours", scopeId: "main" } }) });
    }
    if (p.endsWith("/verses/settings")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function shot(name: string) {
  await fs.promises.mkdir(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

test("manager sees the Open Hours materials shelf (global + cadence) with cards + file note", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  const shelf = page.locator('[data-role="open-hours-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveAttribute("data-can-manage", "true");
  await expect(shelf.locator('[data-role="recipe-resource-card"]')).toHaveCount(3);
  await expect(shelf.locator('[data-role="recipe-resources-file-warning"]')).toBeVisible();
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toBeVisible();

  const cadenceShelf = page.locator('[data-role="open-hours-cadence-resources"]').first();
  await expect(cadenceShelf).toBeVisible();
  await expect(cadenceShelf.locator('[data-role="recipe-resource-card"]')).toHaveCount(3);

  // The members-only PDF carries a "private file" tag (signed access).
  const privateCard = shelf.locator('[data-role="recipe-resource-card"][data-resource-id="res-private"]');
  await expect(privateCard.locator('[data-role="recipe-resource-file-tag"]')).toHaveAttribute("data-access-mode", "private");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-open-hours-manager.png"), fullPage: true });
});

test("manager — private file opens through the signed access endpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  const shelf = page.locator('[data-role="open-hours-resources"]').first();
  const privateCard = shelf.locator('[data-role="recipe-resource-card"][data-resource-id="res-private"]');
  const accessReq = page.waitForRequest((req) => /\/resources\/res-private\/access$/.test(req.url()), { timeout: 15000 });
  await privateCard.locator('[data-role="recipe-resource-open"]').click();
  await accessReq;
});

test("manager opens the attach-from-library picker", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  const shelf = page.locator('[data-role="open-hours-resources"]').first();
  await shelf.locator('[data-role="recipe-resources-attach-open"]').click();
  await expect(shelf.locator('[data-role="recipe-resources-attach-library"]')).toBeVisible();
  // "Style guide" is the only library resource not already attached.
  await expect(shelf.locator('[data-role="recipe-resources-attach-row"]')).toHaveCount(1);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-open-hours-attach-picker.png"), fullPage: false });
});

test("manager sees an empty attach affordance when no materials", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner", stocked: false });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  const shelf = page.locator('[data-role="open-hours-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toBeVisible();
  await shelf.locator('[data-role="recipe-resources-toggle"]').click();
  await expect(shelf.locator('[data-role="recipe-resources-empty"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-open-hours-empty-manager.png"), fullPage: false });
});

test("member sees a read-only materials shelf (no manage controls)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "member" });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');

  const shelf = page.locator('[data-role="open-hours-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveAttribute("data-can-manage", "false");
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="recipe-resource-detach"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="recipe-resource-report"]').first()).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-open-hours-member-readonly.png"), fullPage: false });
});

test("mobile — materials shelf renders without crushing the room", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-open-hours/feed");
  await waitForAppReady(page, '[data-role="ritual"]');
  await expect(page.locator('[data-role="open-hours-resources"]').first()).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-open-hours-mobile.png"), fullPage: true });
});
