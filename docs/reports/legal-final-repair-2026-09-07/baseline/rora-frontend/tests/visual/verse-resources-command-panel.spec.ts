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
const VERSE_ID = 701;

type ResourceMode = "ready" | "unavailable";

const RESOURCE_ROWS = [
  {
    id: "res-link",
    resourceType: "link",
    title: "Launch checklist",
    description: "Owner setup reference for the room.",
    url: "https://docs.rora.test/launch",
    visibility: "members",
    status: "active",
    moderationStatus: "clean",
    createdAt: "2026-06-01T12:00:00.000Z",
    updatedAt: "2026-06-09T12:00:00.000Z",
    viewerCanManage: true,
  },
  {
    id: "res-text",
    resourceType: "text",
    title: "House norms",
    description: "Keep feedback direct, specific, and useful.",
    visibility: "owner_only",
    status: "active",
    moderationStatus: "clean",
    metadata: { body: "Keep feedback direct, specific, and useful." },
    createdAt: "2026-06-02T12:00:00.000Z",
    updatedAt: "2026-06-10T12:00:00.000Z",
    viewerCanManage: true,
  },
  {
    id: "res-file",
    resourceType: "pdf",
    title: "Public deck",
    description: "Public-safe PDF for members.",
    visibility: "public",
    status: "active",
    moderationStatus: "clean",
    storage: {
      bucket: "rora-media",
      objectKey: "verse/701/resources/public-deck.pdf",
      publicUrl: "https://cdn.rora.test/storage/v1/object/public/rora-media/verse/701/resources/public-deck.pdf",
      mimeType: "application/pdf",
      sizeBytes: 442102,
      originalFilename: "public-deck.pdf",
      publicSafe: true,
    },
    createdAt: "2026-06-03T12:00:00.000Z",
    updatedAt: "2026-06-11T12:00:00.000Z",
    viewerCanManage: true,
  },
];

const RESOURCE_LINKS: Record<string, Array<Record<string, unknown>>> = {
  "res-link": [
    { id: "link-verse", resourceId: "res-link", scopeType: "verse", scopeId: null, accessRestriction: null, createdAt: "2026-06-09T12:00:00.000Z" },
  ],
  "res-text": [],
  "res-file": [
    { id: "file-verse", resourceId: "res-file", scopeType: "verse", scopeId: null, accessRestriction: null, createdAt: "2026-06-11T12:00:00.000Z" },
  ],
};

function hearthPayload() {
  const cfg = {
    name: "Resource Room",
    slug: "resources-proof",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe: "hearth",
    hero: { type: "palette", value: "#111111" },
  };
  const out = compileVersePayload("aesthetic_club", cfg, { verseId: VERSE_ID });
  if (!out.valid) throw new Error(`compile failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { cfg, payload: out.payload };
}

const LOUNGE = {
  ok: true,
  viewer: { isMember: true, canManage: true, canDrop: true, canSetMood: true, canLeaveTrace: true },
  ambient: { state: { kind: "mood", label: "steady", warmth: 55 }, tokens: {} },
  presence: { activeMemberCount: 1, recentTraces: [] },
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
  viewer: { canManage: true, canRespond: true, subaccountId: 9701 },
  livePrompt: { id: "p1", text: "What should stay visible this week?", responseShape: "short_text", responseOptions: [], status: "live" },
  viewerResponse: null,
  recentResponses: [],
  reactions: {},
  responseCount: 0,
  setup: { firstPromptComplete: true },
};

async function shot(name: string) {
  await fs.promises.mkdir(SCREENSHOT_DIR, { recursive: true });
  return path.join(SCREENSHOT_DIR, name);
}

async function mockVerse(page: Page, { role = "owner", resourcesMode = "ready" }: { role?: string; resourcesMode?: ResourceMode } = {}) {
  const { cfg, payload } = hearthPayload();
  const created: Array<Record<string, unknown>> = [];

  await page.route("**/verses/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();

    if (p.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) });
    }
    if (p.includes("/verses/enter/")) {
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
            id: 9701,
            user_id: role === "member" ? 1002 : 1001,
            verse_id: VERSE_ID,
            versetype: "aesthetic_club",
            username: role === "member" ? "member_user" : "owner_user",
            profiledata: { username: role === "member" ? "member_user" : "owner_user", displayName: role === "member" ? "Member User" : "Owner User" },
            membership: { role, status: "active" },
          },
        }),
      });
    }
    if (p === `/verses/${VERSE_ID}/members`) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ members: [{ id: 1001, subaccount_id: 9701, role: "owner", display_name: "Owner User", username: "owner_user" }] }),
      });
    }
    if (p === `/verses/${VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {} }) });
    if (p === `/verses/${VERSE_ID}/prompts/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(PROMPT) });
    if (p === `/verses/${VERSE_ID}/hearth/lounge`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(LOUNGE) });

    if (p === `/verses/${VERSE_ID}/resources`) {
      if (resourcesMode === "unavailable") {
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "verse resource tables are not applied yet", code: "VERSE_RESOURCE_TABLES_ABSENT" }),
        });
      }
      if (method === "GET") {
        const canManage = role !== "member";
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            resources: [...created, ...RESOURCE_ROWS].map((row) => ({ ...row, viewerCanManage: canManage })),
            viewer: { role, isMember: true, canManage, canCreate: canManage },
          }),
        });
      }
      if (method === "POST") {
        const contentType = route.request().headers()["content-type"] || "";
        const body = contentType.includes("multipart/form-data")
          ? { resource_type: "file", title: "Uploaded proof file", visibility: "members" }
          : route.request().postDataJSON();
        const resource = {
          id: `created-${created.length + 1}`,
          resourceType: body.resource_type,
          title: body.title,
          description: body.description || body.metadata?.body || "",
          url: body.url || null,
          visibility: body.visibility || "members",
          status: "active",
          moderationStatus: "clean",
          createdAt: "2026-06-20T12:00:00.000Z",
          updatedAt: "2026-06-20T12:00:00.000Z",
          ...(body.resource_type === "file" ? {
            storage: {
              publicSafe: true,
              publicUrl: "https://cdn.rora.test/storage/v1/object/public/rora-media/proof.txt",
              originalFilename: "proof.txt",
              mimeType: "text/plain",
              sizeBytes: 12,
            },
          } : {}),
        };
        created.unshift(resource);
        RESOURCE_LINKS[resource.id as string] = body.scope_type === "verse"
          ? [{ id: `created-link-${created.length}`, resourceId: resource.id, scopeType: "verse", scopeId: null, accessRestriction: null }]
          : [];
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true, resource, links: RESOURCE_LINKS[resource.id as string] }),
        });
      }
    }

    const resourceMatch = p.match(new RegExp(`^/verses/${VERSE_ID}/resources/([^/]+)(?:/(.*))?$`));
    if (resourceMatch) {
      const resourceId = decodeURIComponent(resourceMatch[1]);
      const tail = resourceMatch[2] || "";
      const resource = [...created, ...RESOURCE_ROWS].find((row) => row.id === resourceId) || RESOURCE_ROWS[0];
      if (tail === "links" && method === "GET") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, links: RESOURCE_LINKS[resourceId] || [] }) });
      }
      if (tail === "links" && method === "POST") {
        const payload = route.request().postDataJSON();
        const link = { id: `link-${Date.now()}`, resourceId, scopeType: payload.scope_type, scopeId: payload.scope_id || null, accessRestriction: payload.access_restriction || null };
        RESOURCE_LINKS[resourceId] = [link, ...(RESOURCE_LINKS[resourceId] || [])];
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, link }) });
      }
      if (tail.startsWith("links/") && method === "DELETE") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, removed: 1 }) });
      }
      if (tail === "archive" && method === "POST") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resource: { ...resource, status: "archived" } }) });
      }
      if (!tail && method === "GET") {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ ok: true, resource, permissions: { canManage: role !== "member" }, links: RESOURCE_LINKS[resourceId] || [] }),
        });
      }
      if (!tail && method === "PATCH") {
        const patch = route.request().postDataJSON();
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resource: { ...resource, ...patch } }) });
      }
      if (!tail && method === "DELETE") {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resource: { ...resource, status: "deleted" } }) });
      }
    }

    if (p.endsWith("/verses/settings")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });

  return { created };
}

async function openResourcesPanel(page: Page, role = "owner") {
  await page.addInitScript(() => {
    try {
      localStorage.removeItem("rora:selfVerseCmdLauncher:pos:v2");
      localStorage.setItem("rora:selfVerseCmdLauncher:collapsed:v2", "1");
    } catch { /* ignore */ }
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/verse/resources-proof/feed");
  await waitForAppReady(page, '[data-role="recipe-topbar"]');
  if (role === "member") {
    await page.keyboard.press("Control+K");
  } else {
    await page.locator(".rora-cmd-launcher__button").click();
  }
  await expect(page.locator(".v-overlay-panel--command-panel")).toBeVisible();
  await page.locator('[data-role="command-panel-section-button"][data-section="resources"]').click();
  await expect(page.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "resources");
}

test("owner manages the Command Panel resource library", async ({ page }) => {
  await mockAuthenticatedApi(page);
  const mock = await mockVerse(page, { role: "owner", resourcesMode: "ready" });
  await openResourcesPanel(page, "owner");

  await expect(page.locator('[data-role="command-panel-resources"]')).toBeVisible();
  await expect(page.locator('[data-role="resource-row"]')).toHaveCount(3);
  await page.locator('[data-role="resource-row"][data-resource-id="res-file"]').click();
  await expect(page.locator('[data-role="resource-detail-public-warning"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-library.png"), fullPage: false });

  await page.locator('[data-role="resource-create-link"]').click();
  await expect(page.locator('[data-role="resource-create-link-form"]')).toBeVisible();
  await page.locator('[data-role="resource-title-input"]').fill("Created link");
  await page.locator('[data-role="resource-url-input"]').fill("https://example.test/created");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-create-link.png"), fullPage: false });

  await page.locator('[data-role="resource-form-submit"]').click();
  await expect.poll(() => mock.created.length).toBe(1);
  expect(mock.created[0].resourceType).toBe("link");
  expect(mock.created[0].url).toBe("https://example.test/created");

  await page.locator('[data-role="resource-create-file"]').click();
  // R6: the upload form defaults to "members" visibility, which is private
  // signed-access storage — the notice reassures (no permanent public URL)
  // rather than warning "do not upload private files".
  await expect(page.locator('[data-role="resource-upload-warning"]')).toContainText("signed access");
  await expect(page.locator('[data-role="resource-upload-warning"]')).toHaveAttribute("data-access-mode", "private");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-upload-warning.png"), fullPage: false });

  // Switching visibility to Public swaps to the permanent-public-URL warning.
  await page.locator('[data-role="resource-visibility-input"]').selectOption("public");
  await expect(page.locator('[data-role="resource-upload-warning"]')).toContainText("permanent public link");
  await expect(page.locator('[data-role="resource-upload-warning"]')).toHaveAttribute("data-access-mode", "public");
});

test("member sees read-only resource state", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockVerse(page, { role: "member", resourcesMode: "ready" });
  await openResourcesPanel(page, "member");

  await expect(page.locator('[data-role="resource-readonly-banner"]')).toBeVisible();
  await expect(page.locator('[data-role="resource-create-link"]')).toHaveCount(0);
  await page.locator('[data-role="resource-row"][data-resource-id="res-link"]').click();
  await expect(page.locator('[data-role="resource-readonly-note"]')).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-readonly.png"), fullPage: false });
});

test("resource report action opens the report sheet from the detail (R4)", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockVerse(page, { role: "member", resourcesMode: "ready" });
  await openResourcesPanel(page, "member");

  await page.locator('[data-role="resource-row"][data-resource-id="res-link"]').click();
  const reportBtn = page.locator('[data-role="resource-report"]');
  await expect(reportBtn).toBeVisible();
  await reportBtn.click();

  const sheet = page.locator('[data-role="report-target-sheet"][data-target-type="resource"]');
  await expect(sheet).toBeVisible();

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-report-action.png"), fullPage: false });
});

test("resource backend unavailable state is visible and stable", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockVerse(page, { role: "owner", resourcesMode: "unavailable" });
  await openResourcesPanel(page, "owner");

  await expect(page.locator('[data-role="resource-library-unavailable"]')).toBeVisible();
  await expect(page.locator('[data-role="resource-library-unavailable"]')).toContainText("Resource library unavailable");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-command-panel-unavailable.png"), fullPage: false });
});

test("R5 platform awareness — resource status appears in Command Panel diagnostics", async ({ page }) => {
  await mockAuthenticatedApi(page);
  await mockVerse(page, { role: "owner", resourcesMode: "ready" });
  await openResourcesPanel(page, "owner");

  await page.locator('[data-role="command-panel-section-button"][data-section="diagnostics"]').click();
  await expect(page.locator('[data-role="command-panel-section-content"]')).toHaveAttribute("data-section", "diagnostics");
  const statusCommand = page.locator('[data-command-id="resources:status"]');
  await expect(statusCommand).toBeVisible();
  await expect(statusCommand).toContainText("Open resource status");

  await stabilizeForScreenshot(page);
  await page.screenshot({ path: await shot("verse-resources-r5-platform-awareness.png"), fullPage: false });
});
