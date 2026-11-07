// CROSS-VERSE RESOURCE PACKS — XR-R1 Command Panel visual QA spec.
//
// Proves the official Resource Pack import surface inside the Command Panel
// Resource Library (parking2 §21 Visual tests):
//   • "Import starter pack" affordance in the Resource Library createbar
//   • pack list panel (compatible + incompatible + already-imported states)
//   • pack preview with resolved placement badges + a skipped-placement warning
//   • already-imported preview state
//   • mobile layout
//
// API traffic is mocked at the route layer (matches the rest of tests/visual/).
// Reuses the certified channel-hub fixture to mount a self-verse whose Command
// Panel is reachable; only the resource + resource-pack routes are pack-specific.

import { expect, Page, test, Route } from "@playwright/test";
import * as path from "node:path";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, stabilizeForScreenshot } from "./helpers";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIXTURE_PATH = path.resolve(__dirname, "channel-hub.fixture.json");
const VERSE_FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8")) as {
  id: number;
  slug: string;
  manifest: Record<string, unknown>;
  rooms: Array<{ id: number; name: string; channels: Array<Record<string, unknown>> }>;
};

const SCREENSHOT_DIR = path.resolve(
  __dirname,
  "../../../docs/reports/platform-reconstruction",
);

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

function shotPath(name: string) {
  return path.join(SCREENSHOT_DIR, `${name}.png`);
}

// ─── Pack fixtures (what the mocked backend returns) ──────────────────────────
const PACK_LIST = [
  { slug: "channel-hub-starter-kit", version: "1.0.0", title: "Channel Hub Starter Kit", description: "Starter materials for a Channel Hub — channel norms, an announcement template, and a downloadable announcement kit.", tags: ["starter", "channels"], itemCount: 4, compatible: true, alreadyImported: false, createdByLabel: "Rora" },
  { slug: "verse-starter-kit", version: "1.0.0", title: "Verse Starter Kit", description: "A neutral starting set for any new Verse.", tags: ["starter", "generic"], itemCount: 3, compatible: true, alreadyImported: true, createdByLabel: "Rora" },
  { slug: "open-hours-host-kit", version: "1.0.0", title: "Open Hours Host Kit", description: "Starter notes and links for running an Open Hours session.", tags: ["host", "open_hours"], itemCount: 4, compatible: false, alreadyImported: false, createdByLabel: "Rora" },
];

const CHANNEL_PREVIEW = {
  ok: true,
  mode: "default",
  compatible: true,
  compatibilityReason: "Compatible with this Verse's recipe.",
  alreadyImported: false,
  canImport: true,
  blockedReason: null,
  fileBackedCount: 1,
  missingAssetCount: 0,
  warnings: ['"Resource guide": channel.default skipped — this Verse has no live channel.'],
  pack: PACK_LIST[0],
  items: [
    {
      key: "channel-norms", resourceType: "text", title: "Channel norms", description: "Posting norms for the default channel.",
      visibility: "members", placements: ["verse.library", "channel.default"],
      resolvedPlacements: [{ scopeType: "verse", scopeId: null }, { scopeType: "channel", scopeId: "ch-1" }],
      unresolvedPlacements: [], warnings: [], willImport: true,
    },
    {
      key: "announcement-template", resourceType: "text", title: "Announcement template", description: "A reusable template for channel announcements.",
      visibility: "members", placements: ["verse.library", "channel.default"],
      resolvedPlacements: [{ scopeType: "verse", scopeId: null }, { scopeType: "channel", scopeId: "ch-1" }],
      unresolvedPlacements: [], warnings: [], willImport: true,
    },
    {
      key: "resource-guide", resourceType: "link", title: "Resource guide", description: "A guide link for members finding their way around.",
      visibility: "members", placements: ["verse.library", "channel.default"],
      resolvedPlacements: [{ scopeType: "verse", scopeId: null }],
      unresolvedPlacements: [{ intent: "channel.default", warning: "Channel placement skipped — this Verse has no live channel." }],
      warnings: ["Channel placement skipped — this Verse has no live channel."], willImport: true,
    },
    {
      key: "announcement-kit-file", resourceType: "file", title: "Announcement kit (file)", description: "A downloadable announcement format for channel posts.",
      visibility: "members", fileBacked: true,
      assetPreview: { filename: "announcement-kit.md", mimeType: "text/markdown", sizeBytes: 738, available: true, warning: null },
      placements: ["verse.library", "channel.default"],
      resolvedPlacements: [{ scopeType: "verse", scopeId: null }, { scopeType: "channel", scopeId: "ch-1" }],
      unresolvedPlacements: [], warnings: [], willImport: true,
    },
  ],
};

const IMPORTED_PREVIEW = {
  ...CHANNEL_PREVIEW,
  pack: PACK_LIST[1],
  compatibilityReason: "Generic pack — compatible with any Verse.",
  alreadyImported: true,
  canImport: false,
  blockedReason: "This pack version is already imported into this Verse.",
  fileBackedCount: 0,
  warnings: [],
  items: [
    { key: "welcome-note", resourceType: "text", title: "Welcome to this space", description: "A short welcome note.", visibility: "members", placements: ["verse.library"], resolvedPlacements: [{ scopeType: "verse", scopeId: null }], unresolvedPlacements: [], warnings: [], willImport: true },
    { key: "community-guidelines", resourceType: "text", title: "Community guidelines", description: "Baseline norms.", visibility: "members", placements: ["verse.library"], resolvedPlacements: [{ scopeType: "verse", scopeId: null }], unresolvedPlacements: [], warnings: [], willImport: true },
    { key: "owner-checklist", resourceType: "text", title: "Owner setup checklist", description: "A quick checklist.", visibility: "owner_only", placements: ["verse.library"], resolvedPlacements: [{ scopeType: "verse", scopeId: null }], unresolvedPlacements: [], warnings: [], willImport: true },
  ],
};

async function mockVerseShell(page: Page) {
  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_FIXTURE.id }) }),
  );
  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        verse: VERSE_FIXTURE, manifest: VERSE_FIXTURE.manifest,
        subAcc: { id: 9001, versetype: "self_verse", username: "visual_user", membership: { role: "owner" }, profiledata: { username: "visual_user", name: "Visual User" } },
      }),
    }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/rooms`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ rooms: VERSE_FIXTURE.rooms }) }),
  );
  await page.route("**/verses/chat/messages**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: [] }) }),
  );
  await page.route((url) => url.pathname.endsWith("/verses/settings"), (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) }),
  );
  await page.route("**/verses/chat/presence/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/recipeState`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { reads: [], latest_message_at: [], setup_tasks: [], pins: [], dismissed_suggestions: [], access_requests: [] } }) }),
  );
  await page.route(`**/verses/${VERSE_FIXTURE.id}/members`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [], owner_user_id: 9001 }) }),
  );

  // Resource Library (empty, manager viewer).
  await page.route(`**/verses/${VERSE_FIXTURE.id}/resources*`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: [], viewer: { canManage: true, canCreate: true, role: "owner", isMember: true } }) }),
  );

  // Resource packs list.
  await page.route(`**/verses/${VERSE_FIXTURE.id}/resource-packs`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, verseId: VERSE_FIXTURE.id, recipeKey: "channel_hub", packs: PACK_LIST }) }),
  );
  // Pack preview (slug-aware).
  await page.route(`**/verses/${VERSE_FIXTURE.id}/resource-packs/*/preview*`, (route: Route) => {
    const url = route.request().url();
    const body = url.includes("verse-starter-kit") ? IMPORTED_PREVIEW : CHANNEL_PREVIEW;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, ...body }) });
  });
  // Pack import (returns a file-backed success summary).
  await page.route(`**/verses/${VERSE_FIXTURE.id}/resource-packs/*/import`, (route: Route) =>
    route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true, alreadyImported: false, importRun: { id: "run-1", status: "completed" },
        createdResources: [{ id: "r1" }, { id: "r2" }, { id: "r3" }, { id: "r4" }],
        createdLinks: [{ id: "l1" }, { id: "l2" }], warnings: [],
        summary: { resourceCount: 4, linkCount: 2, fileBackedCount: 1 },
      }),
    }),
  );
}

async function openResourceSection(page: Page) {
  await page.goto(`/verse/${VERSE_FIXTURE.slug}/messages`);
  await page.waitForSelector('[data-region-policy="four_region_chat"], .v-chat', { timeout: 30000 });
  await page.keyboard.press("Control+K");
  await page.waitForTimeout(150);
  const panel = page.locator('[data-role="command-panel"]').first();
  await expect(panel, "command panel must open").toBeVisible();
  const resourcesBtn = panel.locator('[data-role="command-panel-section-button"][data-section="resources"]').first();
  await resourcesBtn.click();
  await page.waitForSelector('[data-role="command-panel-resources"]', { timeout: 10000 });
  await stabilizeForScreenshot(page);
}

test.describe("Cross-Verse Resource Packs — Command Panel import", () => {
  test("desktop — Resource Library shows the Import starter pack affordance", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    const importBtn = page.locator('[data-role="resource-import-pack"]').first();
    await expect(importBtn, "managers see Import starter pack").toBeVisible();
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-import-affordance"), fullPage: false });
  });

  test("desktop — pack list shows compatible / incompatible / already-imported", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    await page.locator('[data-role="resource-import-pack"]').first().click();
    await page.waitForSelector('[data-role="resource-packs-list"]', { timeout: 10000 });
    const rows = page.locator('[data-role="resource-pack-row"]');
    await expect(rows).toHaveCount(3);
    await expect(page.locator('[data-role="resource-pack-row"][data-compatible="false"]').first()).toBeVisible();
    await expect(page.locator('[data-role="resource-pack-row"][data-already-imported="true"]').first()).toBeVisible();
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-list"), fullPage: false });
  });

  test("desktop — pack preview shows placement badges + skipped warning", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    await page.locator('[data-role="resource-import-pack"]').first().click();
    await page.locator('[data-role="resource-pack-row"][data-pack-slug="channel-hub-starter-kit"]').first().click();
    await page.waitForSelector('[data-role="resource-pack-preview"]', { timeout: 10000 });
    await expect(page.locator('[data-role="resource-pack-placement-badges"]').first()).toBeVisible();
    await expect(page.locator('[data-role="resource-pack-warnings"]').first()).toBeVisible();
    await expect(page.locator('[data-role="resource-pack-import"]').first()).toBeEnabled();
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-preview"), fullPage: false });
  });

  test("desktop — file-backed preview shows asset metadata + import counts files", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    await page.locator('[data-role="resource-import-pack"]').first().click();
    await page.locator('[data-role="resource-pack-row"][data-pack-slug="channel-hub-starter-kit"]').first().click();
    await page.waitForSelector('[data-role="resource-pack-preview"]', { timeout: 10000 });

    const asset = page.locator('[data-role="resource-pack-asset"]').first();
    await expect(asset, "file-backed item shows an asset metadata row").toBeVisible();
    await expect(asset).toContainText("announcement-kit.md");
    await expect(asset).toContainText("text/markdown");
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-file-backed-preview"), fullPage: false });

    await page.locator('[data-role="resource-pack-import"]').first().click();
    const result = page.locator('[data-role="resource-pack-import-result"]').first();
    await expect(result, "import success summary appears").toBeVisible();
    await expect(result).toContainText("file");
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-file-backed-import"), fullPage: false });
  });

  test("desktop — already-imported pack preview blocks import", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.desktop);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    await page.locator('[data-role="resource-import-pack"]').first().click();
    await page.locator('[data-role="resource-pack-row"][data-pack-slug="verse-starter-kit"]').first().click();
    await page.waitForSelector('[data-role="resource-pack-preview"]', { timeout: 10000 });
    await expect(page.locator('[data-role="resource-pack-already-imported"]').first()).toBeVisible();
    await expect(page.locator('[data-role="resource-pack-import"]').first()).toBeDisabled();
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-already-imported"), fullPage: false });
  });

  test("mobile — pack preview layout", async ({ page }) => {
    await page.setViewportSize(VIEWPORTS.mobile);
    await mockAuthenticatedApi(page);
    await mockVerseShell(page);
    await openResourceSection(page);

    await page.locator('[data-role="resource-import-pack"]').first().click();
    await page.locator('[data-role="resource-pack-row"][data-pack-slug="channel-hub-starter-kit"]').first().click();
    await page.waitForSelector('[data-role="resource-pack-preview"]', { timeout: 10000 });
    await stabilizeForScreenshot(page);
    await page.screenshot({ path: shotPath("cross-verse-resource-packs-mobile"), fullPage: true });
  });
});
