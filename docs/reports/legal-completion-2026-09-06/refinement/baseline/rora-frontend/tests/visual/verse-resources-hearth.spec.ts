// VERSE RESOURCES HC-R2 — Hearth runtime materials visual proof.
//
// Route-level render proof for the real app shell + real hybridClubLounge block
// in Hearth configuration, with the HC-R2 HearthRoomMaterials rail (`hearth/main`)
// in the side column near Host Steward. Network reads/writes are MOCKED; the live
// DB flow is covered by the hybridClubResourceAdaptersContract + the live E2E probe.
//
// Proves: compact host-curated room materials (manager) with cards + the signed/
// public file note, an empty manager attach affordance, member read-only, and the
// compact/mobile state staying soft (never a sterile file cabinet).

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

const VERSE_ID = 708;
const DROP_ID = "33333333-3333-4333-8333-333333333337";

function hearthPayload() {
  const cfg = {
    name: "Ember House", slug: "verse-resources-hearth", tone: "intimate",
    privacy: "invite_only", archetype: "hybrid_club", recipe: "hearth",
    hero: { type: "palette", value: "#e8a24a" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`Hearth compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

function hearthLounge(role: string) {
  const canManage = role !== "member";
  return {
    ok: true,
    viewer: { isMember: true, role, subaccountId: canManage ? 9001 : 9002, canManage, canDrop: true, canSetMood: canManage, canLeaveTrace: true },
    ambient: { state: { kind: "mood", label: "slow & golden", warmth: 74 }, tokens: { "--hc-ambient-accent": "#e8a24a", "--hc-ambient-surface": "rgba(232,162,74,0.13)", "--hc-ambient-glow": "rgba(232,162,74,0.18)" } },
    presence: { activeMemberCount: 2, recentTraces: [] },
    drops: [{ id: DROP_ID, verseId: VERSE_ID, subaccountId: 9002, kind: "note", body: "the room keeps this note warm", url: null, status: "visible", isOwn: false, createdAt: "2026-06-16T05:29:04.000Z" }],
    pinnedDrop: { ok: true, pin: null, target: null, hiddenTarget: false },
    analytics: { hasMood: true, traceCount: 0, softDropCount: 1, activeMemberCount: 2, moderationQueueSize: 0 },
    setup: { moodSetComplete: true, firstDropComplete: true },
    supportState: {},
    hostSteward: { available: canManage, health: {}, setup: {}, moderation: { available: canManage, queueSize: 0, summary: {} } },
    availability: { drops: true, pins: true, available: true },
  };
}

function materials() {
  return [
    {
      link: { id: "main-lk-link", resourceId: "res-link", scopeType: "hearth", scopeId: "main" },
      resource: { id: "res-link", resourceType: "link", title: "House guidelines", url: "https://docs.rora.test/house", description: "How we keep the room warm.", visibility: "members", status: "active", moderationStatus: "clean" },
    },
    {
      link: { id: "main-lk-text", resourceId: "res-text", scopeType: "hearth", scopeId: "main", note: "Keep close." },
      resource: { id: "res-text", resourceType: "text", title: "Welcome note", description: "Pull up a chair. Say hello when you can.", metadata: { body: "Pull up a chair. Say hello when you can." }, visibility: "members", status: "active", moderationStatus: "clean" },
    },
    {
      link: { id: "main-lk-pdf", resourceId: "res-private", scopeType: "hearth", scopeId: "main" },
      resource: {
        id: "res-private", resourceType: "pdf", title: "Host references", description: "Members-only (signed access).", visibility: "members", status: "active", moderationStatus: "clean",
        storage: { bucket: "rora-resource-private", objectKey: "verse/708/resources/refs.pdf", publicUrl: null, accessMode: "private", isPrivate: true, mimeType: "application/pdf", sizeBytes: 51234, originalFilename: "refs.pdf", publicSafe: false },
      },
    },
  ];
}

const LIBRARY = [
  ...materials().map((e) => e.resource),
  { id: "res-extra", resourceType: "link", title: "Playlist", description: "A warm playlist.", url: "https://docs.rora.test/playlist", visibility: "members", status: "active", moderationStatus: "clean" },
];

async function mockApi(page: Page, { role = "owner", stocked = true }: { role?: string; stocked?: boolean } = {}) {
  const { cfg, payload } = hearthPayload();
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
        subAcc: { id: canManage ? 9001 : 9002, user_id: canManage ? 1001 : 1002, verse_id: VERSE_ID, versetype: "aesthetic_club", username: canManage ? "visual_user" : "member_user", profiledata: { username: canManage ? "visual_user" : "member_user", displayName: canManage ? "Visual User" : "Member User", name: canManage ? "Visual User" : "Member User" }, membership: { role, status: "active" } },
      }) });
    }
    if (p === `/verses/${VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    if (p === `/verses/${VERSE_ID}/hearth/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(hearthLounge(role)) });
    if (p === `/verses/${VERSE_ID}/prompts/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, recipeKey: "hearth", viewer: { canManage, subaccountId: canManage ? 9001 : 9002 }, livePrompt: null, recentResponses: [], reactions: {}, responseCount: 0, setup: {} }) });
    if (p === `/verses/${VERSE_ID}/open-hours/today`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, viewer: {}, cadence: null, setup: {} }) });

    // ── HC-R2 Hearth resource endpoint ────────────────────────────────────────
    if (p === `/verses/${VERSE_ID}/hearth/resources`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, scope: { scopeType: "hearth", scopeId: "main" }, items: stocked ? materials() : [] }) });
    }
    if (p === `/verses/${VERSE_ID}/resources` && method === "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: LIBRARY, viewer: { role, isMember: true, canManage, canCreate: canManage } }) });
    }
    if (/\/resources\/[^/]+\/access$/.test(p)) {
      const isPrivate = /res-private/.test(p);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { mode: isPrivate ? "private" : "public", url: isPrivate ? "https://signed.rora.test/refs.pdf?token=demo&exp=120" : "https://cdn.rora.test/x.pdf", expiresInSeconds: isPrivate ? 120 : null, mimeType: "application/pdf", originalFilename: "refs.pdf" } }) });
    }
    if (/\/resources\/[^/]+\/links(\/[^/]+)?$/.test(p)) {
      if (method === "DELETE") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, removed: 1 }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, link: { id: "lk-created", scopeType: "hearth", scopeId: "main" } }) });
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

test("manager sees the compact Hearth room materials rail with cards + file note", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-hearth/feed");
  await waitForAppReady(page, '[data-role="hearth-ga-layout"]');

  const shelf = page.locator('[data-role="hearth-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveAttribute("data-variant", "hearth");
  await expect(shelf).toHaveAttribute("data-can-manage", "true");
  await expect(shelf.locator('[data-role="recipe-resource-card"]')).toHaveCount(3);
  await expect(shelf.locator('[data-role="recipe-resources-file-warning"]')).toBeVisible();
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toBeVisible();

  const privateCard = shelf.locator('[data-role="recipe-resource-card"][data-resource-id="res-private"]');
  await expect(privateCard.locator('[data-role="recipe-resource-file-tag"]')).toHaveAttribute("data-access-mode", "private");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-hearth-manager.png"), fullPage: true });
});

test("manager — private file opens through the signed access endpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-hearth/feed");
  await waitForAppReady(page, '[data-role="hearth-ga-layout"]');

  const shelf = page.locator('[data-role="hearth-resources"]').first();
  const privateCard = shelf.locator('[data-role="recipe-resource-card"][data-resource-id="res-private"]');
  const accessReq = page.waitForRequest((req) => /\/resources\/res-private\/access$/.test(req.url()), { timeout: 15000 });
  await privateCard.locator('[data-role="recipe-resource-open"]').click();
  await accessReq;
});

test("manager sees an empty attach affordance when no materials", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner", stocked: false });
  await page.goto("/verse/verse-resources-hearth/feed");
  await waitForAppReady(page, '[data-role="hearth-ga-layout"]');

  const shelf = page.locator('[data-role="hearth-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toBeVisible();
  await shelf.locator('[data-role="recipe-resources-toggle"]').click();
  await expect(shelf.locator('[data-role="recipe-resources-empty"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-hearth-empty-manager.png"), fullPage: false });
});

test("member sees a read-only room materials rail (no manage controls)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "member" });
  await page.goto("/verse/verse-resources-hearth/feed");
  await waitForAppReady(page, '[data-role="hearth-ga-layout"]');

  const shelf = page.locator('[data-role="hearth-resources"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveAttribute("data-can-manage", "false");
  await expect(shelf.locator('[data-role="recipe-resources-attach-open"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="recipe-resource-detach"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="recipe-resource-report"]').first()).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-hearth-member-readonly.png"), fullPage: false });
});

test("mobile — compact materials rail stays soft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await mockApi(page, { role: "owner" });
  await page.goto("/verse/verse-resources-hearth/feed");
  await waitForAppReady(page, '[data-role="hearth-ga-layout"]');
  await expect(page.locator('[data-role="hearth-resources"]').first()).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-hearth-mobile.png"), fullPage: true });
});
