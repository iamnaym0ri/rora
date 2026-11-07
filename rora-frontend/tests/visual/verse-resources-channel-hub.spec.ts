// VERSE RESOURCES R3 — Channel Hub runtime resource shelf visual proof.
//
// Reuses the channel_hub fixture + route-mock pattern from channel-hub.spec.ts
// and layers the R3 resource endpoints on top:
//   GET  /verses/:id/channels/:channelId/resources  → { items: [{link,resource}] }
//   GET  /verses/:id/resources                       → library (attach picker)
//   POST /verses/:id/resources/:id/links             → attach
//   DELETE .../links/:linkId                          → detach
//
// Proves: manager shelf with cards + public-safe file warning, attach-from-
// library picker, an empty manager channel affordance, member read-only, and
// the mobile layout staying usable.

import { expect, Page, Route, test } from "@playwright/test";
import * as path from "node:path";
import * as fs from "node:fs";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, stabilizeForScreenshot } from "./helpers";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = path.resolve(__dirname, "channel-hub.fixture.json");
const VERSE_FIXTURE = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8")) as {
  id: number;
  slug: string;
  manifest: Record<string, unknown>;
  rooms: Array<{ id: number; name: string; channels: Array<Record<string, unknown>> }>;
  routes: Record<string, unknown>;
};

const SCREENSHOT_DIR = path.resolve(__dirname, "../../../docs/reports/platform-reconstruction");
const VERSE_ID = VERSE_FIXTURE.id;
// 2000 = start-here (landing channel) carries resources; 2010 = general is empty.
const STOCKED_CHANNEL = 2000;

const CHANNEL_RESOURCE_ITEMS = [
  {
    link: { id: "lk-link", resourceId: "res-link", scopeType: "channel", scopeId: String(STOCKED_CHANNEL), pinned: true, label: null },
    resource: {
      id: "res-link", resourceType: "link", title: "Onboarding checklist",
      description: "Start-here reference for new members.", url: "https://docs.rora.test/onboarding",
      visibility: "members", status: "active", moderationStatus: "clean",
    },
  },
  {
    link: { id: "lk-text", resourceId: "res-text", scopeType: "channel", scopeId: String(STOCKED_CHANNEL), pinned: false, note: "Read before posting." },
    resource: {
      id: "res-text", resourceType: "text", title: "Channel norms",
      description: "Be kind. Stay on topic. Search before asking.",
      metadata: { body: "Be kind. Stay on topic. Search before asking." },
      visibility: "members", status: "active", moderationStatus: "clean",
    },
  },
  {
    link: { id: "lk-pdf", resourceId: "res-pdf", scopeType: "channel", scopeId: String(STOCKED_CHANNEL), pinned: false },
    resource: {
      id: "res-pdf", resourceType: "pdf", title: "Welcome deck",
      description: "Public-safe PDF for the room.", visibility: "public", status: "active", moderationStatus: "clean",
      storage: {
        bucket: "rora-media", objectKey: "verse/9011/resources/welcome.pdf",
        publicUrl: "https://cdn.rora.test/storage/v1/object/public/rora-media/verse/9011/resources/welcome.pdf",
        accessMode: "public", isPrivate: false,
        mimeType: "application/pdf", sizeBytes: 240122, originalFilename: "welcome.pdf", publicSafe: true,
      },
    },
  },
  // R6 — a members-only PDF stored privately: NO publicUrl is ever shaped, so
  // the card must open through the signed access endpoint.
  {
    link: { id: "lk-private", resourceId: "res-private", scopeType: "channel", scopeId: String(STOCKED_CHANNEL), pinned: false },
    resource: {
      id: "res-private", resourceType: "pdf", title: "Members handbook",
      description: "Members-only handbook (signed access).", visibility: "members", status: "active", moderationStatus: "clean",
      storage: {
        bucket: "rora-resource-private", objectKey: "verse/9011/resources/handbook.pdf",
        publicUrl: null, accessMode: "private", isPrivate: true,
        mimeType: "application/pdf", sizeBytes: 88231, originalFilename: "handbook.pdf", publicSafe: false,
      },
    },
  },
];

const LIBRARY_RESOURCES = [
  ...CHANNEL_RESOURCE_ITEMS.map((entry) => entry.resource),
  { id: "res-extra", resourceType: "link", title: "Style guide", description: "Brand + tone reference.", url: "https://docs.rora.test/style", visibility: "members", status: "active", moderationStatus: "clean" },
];

async function shot(name: string) {
  await fs.promises.mkdir(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

function buildMessage(channelId: number) {
  return {
    id: `m-${channelId}-1`, channel_id: channelId, senderSubAccId: 9001, sender_subaccount_id: 9001,
    userHandle: "visual_user", content: "welcome 👋", createdAt: "2026-06-20T18:00:00.000Z",
    sender: { id: 9001, profiledata: { username: "visual_user", name: "Visual User", pfp: "" } },
  };
}

async function mockChannelHub(page: Page, { role = "owner", stockedHasResources = true }: { role?: string; stockedHasResources?: boolean } = {}) {
  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) }));

  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        verse: VERSE_FIXTURE, manifest: VERSE_FIXTURE.manifest,
        subAcc: {
          id: role === "member" ? 9002 : 9001, versetype: "self_verse",
          username: role === "member" ? "member_user" : "visual_user",
          membership: { role }, profiledata: { username: role === "member" ? "member_user" : "visual_user", name: role === "member" ? "Member User" : "Visual User" },
        },
      }),
    }));

  await page.route(`**/verses/${VERSE_ID}/rooms`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ rooms: VERSE_FIXTURE.rooms }) }));

  await page.route("**/verses/chat/messages**", (route: Route) => {
    const channelId = Number(new URL(route.request().url()).searchParams.get("channel_id") || 0);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ messages: channelId ? [buildMessage(channelId)] : [] }) });
  });
  await page.route("**/verses/chat/send", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ message: buildMessage(STOCKED_CHANNEL) }) }));
  await page.route("**/verses/chat/presence/**", (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await page.route((url) => url.pathname.endsWith("/verses/settings"), (route: Route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) }));
  await page.route(`**/verses/${VERSE_ID}/recipeState`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { reads: [], latest_message_at: [], setup_tasks: [], pins: [], dismissed_suggestions: [], access_requests: [] } }) }));
  await page.route(`**/verses/${VERSE_ID}/members`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ members: [], owner_user_id: 9001 }) }));
  await page.route(`**/verses/${VERSE_ID}/channels/*/read`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, read: {} }) }));

  // ── R3 resource endpoints ──────────────────────────────────────────────────
  await page.route(`**/verses/${VERSE_ID}/channels/*/resources`, (route: Route) => {
    const m = new URL(route.request().url()).pathname.match(/\/channels\/(\d+)\/resources$/);
    const channelId = Number(m?.[1] || 0);
    const items = channelId === STOCKED_CHANNEL && stockedHasResources ? CHANNEL_RESOURCE_ITEMS : [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, scope: { scopeType: "channel", scopeId: String(channelId) }, items }) });
  });
  await page.route(`**/verses/${VERSE_ID}/resources`, (route: Route) => {
    if (route.request().method().toUpperCase() === "GET") {
      const canManage = role !== "member";
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: LIBRARY_RESOURCES, viewer: { role, isMember: true, canManage, canCreate: canManage } }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resource: { id: "created-1", resourceType: "link", title: "New link" }, links: [] }) });
  });
  // R6 — permission-gated file access endpoint. Private resource → short-lived
  // signed URL; public/legacy resource → permanent public URL.
  await page.route(`**/verses/${VERSE_ID}/resources/*/access`, (route: Route) => {
    const rid = new URL(route.request().url()).pathname.match(/\/resources\/([^/]+)\/access$/)?.[1] || "";
    const isPrivate = rid === "res-private";
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        access: {
          mode: isPrivate ? "private" : "public",
          url: isPrivate
            ? "https://signed.rora.test/handbook.pdf?token=demo&exp=120"
            : "https://cdn.rora.test/storage/v1/object/public/rora-media/verse/9011/resources/welcome.pdf",
          expiresInSeconds: isPrivate ? 120 : null,
          expiresAt: isPrivate ? new Date(Date.now() + 120000).toISOString() : null,
          mimeType: "application/pdf",
          originalFilename: isPrivate ? "handbook.pdf" : "welcome.pdf",
        },
      }),
    });
  });
  await page.route(`**/verses/${VERSE_ID}/resources/*/links`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, link: { id: "lk-created", scopeType: "channel", scopeId: String(STOCKED_CHANNEL) } }) }));
  await page.route(`**/verses/${VERSE_ID}/resources/*/links/*`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, removed: 1 }) }));

  // ── R4 resource reporting endpoint ───────────────────────────────────────────
  await page.route(`**/verses/${VERSE_ID}/moderation/reports**`, (route: Route) => {
    if (route.request().method().toUpperCase() !== "POST") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          reports: [{
            id: 8001,
            verse_id: VERSE_ID,
            target_type: "resource",
            message_id: "res-pdf",
            reason: "spam",
            status: "open",
            severity: "normal",
            channel_id: STOCKED_CHANNEL,
            reporter_user_id: 9002,
            resource_snapshot: {
              kind: "resource",
              resource_id: "res-pdf",
              verse_id: VERSE_ID,
              title: "Welcome deck",
              resource_type: "pdf",
              visibility: "public",
              status: "active",
              moderation_status: "clean",
              reported_from: {
                scope_type: "channel",
                scope_id: String(STOCKED_CHANNEL),
                channel_id: STOCKED_CHANNEL,
                channel_slug: "start-here",
                surface: "channel_resource_shelf",
              },
              storage: {
                mime_type: "application/pdf",
                size_bytes: 240122,
                original_filename: "welcome.pdf",
                storage_public_safe: true,
              },
            },
          }],
          available: true,
        }),
      });
    }
    const body = JSON.parse(route.request().postData() || "{}");
    return route.fulfill({
      status: 201, contentType: "application/json",
      body: JSON.stringify({ report: { id: 7001, target_type: body.target_type, message_id: body.message_id }, available: true }),
    });
  });
}

async function gotoStage(page: Page) {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos:v2");
      localStorage.setItem("rora:selfVerseCmdLauncher:collapsed:v2", "1");
    } catch { /* ignore */ }
  });
  await page.goto(`/verse/${VERSE_FIXTURE.slug}/messages`);
  await page.waitForSelector('[data-region-policy="four_region_chat"], .v-chat', { timeout: 30000 });
  await stabilizeForScreenshot(page);
}

test("owner sees the channel resource shelf with cards + file warning", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner" });
  await gotoStage(page);

  const shelf = page.locator('[data-role="channel-resource-shelf"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf.locator('[data-role="channel-resource-card"]')).toHaveCount(4);
  await expect(shelf.locator('[data-role="channel-resource-file-warning"]')).toBeVisible();
  await expect(shelf.locator('[data-role="channel-resource-detach"]').first()).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-channel-hub-shelf.png"), fullPage: false });
  await page.screenshot({ path: await shot("verse-resources-channel-hub-file-warning.png"), fullPage: false });
});

test("R6 — private file opens through the signed access endpoint", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner" });
  await gotoStage(page);

  const shelf = page.locator('[data-role="channel-resource-shelf"]').first();
  await expect(shelf).toBeVisible();

  // The private file card carries a "private file" tag; the public one stays "public file".
  const privateCard = shelf.locator('[data-role="channel-resource-card"][data-resource-id="res-private"]');
  const publicCard = shelf.locator('[data-role="channel-resource-card"][data-resource-id="res-pdf"]');
  await expect(privateCard.locator('[data-role="channel-resource-file-tag"]')).toHaveText("private file");
  await expect(privateCard.locator('[data-role="channel-resource-file-tag"]')).toHaveAttribute("data-access-mode", "private");
  await expect(publicCard.locator('[data-role="channel-resource-file-tag"]')).toHaveText("public file");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-r6-private-file-card.png"), fullPage: false });

  // Opening the private file routes through the permission-gated access endpoint
  // (the signed URL is fetched fresh, never read from the shaped resource).
  const accessReq = page.waitForRequest((req) => /\/resources\/res-private\/access$/.test(req.url()), { timeout: 15000 });
  await privateCard.locator('[data-role="channel-resource-open"]').click();
  await accessReq;
});

test("owner opens the attach-from-library picker", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner" });
  await gotoStage(page);

  await page.locator('[data-role="channel-resource-attach-open"]').first().click();
  const lib = page.locator('[data-role="channel-resource-attach-library"]');
  await expect(lib).toBeVisible();
  // "Style guide" is the only library resource not already on the channel.
  await expect(page.locator('[data-role="channel-resource-attach-row"]')).toHaveCount(1);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-channel-hub-attach-picker.png"), fullPage: false });
});

test("manager sees an affordance on an empty channel", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner", stockedHasResources: false });
  await gotoStage(page);

  const shelf = page.locator('[data-role="channel-resource-shelf"]').first();
  await expect(shelf).toBeVisible();
  // Empty channels stay collapsed (non-spammy); the manager affordance lives in
  // the always-visible header. Expand to reveal the empty-state hint.
  await expect(shelf.locator('[data-role="channel-resource-attach-open"]')).toBeVisible();
  await shelf.locator('[data-role="channel-resource-shelf-toggle"]').click();
  await expect(shelf.locator('[data-role="channel-resource-empty"]')).toBeVisible();
  await expect(shelf.locator('[data-role="channel-resource-empty-attach"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-channel-hub-empty-manager.png"), fullPage: false });
});

test("member sees a read-only shelf (no manage controls)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "member" });
  await gotoStage(page);

  const shelf = page.locator('[data-role="channel-resource-shelf"]').first();
  await expect(shelf).toBeVisible();
  await expect(shelf).toHaveAttribute("data-can-manage", "false");
  await expect(shelf.locator('[data-role="channel-resource-attach-open"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="channel-resource-detach"]')).toHaveCount(0);
  await expect(shelf.locator('[data-role="channel-resource-card"]')).toHaveCount(4);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-channel-hub-member-readonly.png"), fullPage: false });
});

test("member can report a resource from the shelf (R4)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "member" });
  await gotoStage(page);

  const shelf = page.locator('[data-role="channel-resource-shelf"]').first();
  await expect(shelf).toBeVisible();
  // The report affordance is available to members (not just managers).
  const reportBtn = shelf.locator('[data-role="channel-resource-report"]').first();
  await expect(reportBtn).toBeVisible();
  await reportBtn.click();

  // The shared report sheet opens, scoped to the resource target.
  const sheet = page.locator('[data-role="report-target-sheet"][data-target-type="resource"]');
  await expect(sheet).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-report-from-channel-shelf.png"), fullPage: false });

  // Pick a reason + submit → success acknowledgement (with placement context sent).
  await sheet.locator('[data-role="report-reason"]').selectOption("spam");
  await sheet.locator('[data-role="report-submit"]').click();
  await expect(page.locator('[data-role="report-success"]')).toBeVisible();
  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-report-form-context.png"), fullPage: false });
});

test("R5 moderation queue shows resource snapshot metadata", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner" });
  await gotoStage(page);

  await page.keyboard.press("Control+K");
  const panel = page.locator('[data-role="command-panel"]').first();
  await expect(panel).toBeVisible();
  await panel.locator('[data-role="command-panel-section-button"][data-section="moderation"]').click();
  const cmd = panel.locator('[data-command-id="moderation:queue"]').first();
  await expect(cmd).toBeVisible();
  await cmd.click();

  const sheet = page.locator('[data-role="action-sheet"][data-sheet="moderationQueue"]').first();
  await expect(sheet).toBeVisible();
  const snapshot = sheet.locator('[data-role="moderation-resource-snapshot"]').first();
  await expect(snapshot).toBeVisible();
  await expect(snapshot).toContainText("Welcome deck");
  await expect(snapshot).toContainText("pdf");
  await expect(snapshot).toContainText("public");
  await expect(snapshot).toContainText("public-safe storage");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-r5-moderation-queue.png"), fullPage: false });
});

test("mobile — shelf renders without crushing chat", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockAuthenticatedApi(page);
  await mockChannelHub(page, { role: "owner" });
  await gotoStage(page);

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-channel-hub-mobile.png"), fullPage: false });
});
