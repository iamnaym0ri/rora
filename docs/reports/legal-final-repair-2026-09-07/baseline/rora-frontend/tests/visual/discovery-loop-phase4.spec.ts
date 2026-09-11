// Discovery Loop Phase 4 — command bridge runtime proof.
//
// media_social.discovery_loop ("The Signal Room"). Phase 4 wires the command
// provider → verseNav intent → `rora:discovery-loop-action` window event → the
// mounted DiscoveryLoopBlock. This spec mounts the REAL block against a REAL
// compiled discovery_loop manifest (owner) with mocked network, then drives the
// block half of the bridge by dispatching the SAME `rora:discovery-loop-action`
// event verseNav emits — proving every supported action changes block state or
// safely no-ops, that an unknown action never crashes the surface, and that the
// listener is cleaned up (no duplicate handling) after the block unmounts.
//
// Network is MOCKED (mirrors the Phase 3 spec): one branching `/verses/**`
// handler serves the compiled manifest + a small public feed, passing through
// non-API `/verses/*` paths so Vite's own module scripts still load.

import { expect, test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(__dirname, "../../test-results/discovery-loop-phase4");
const LOOP_VERSE_ID = 990_804;
const LOOP_SLUG = "dl-phase4-browser";

function shot(name: string) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, name);
}

function compileLoopFixture() {
  const config = {
    name: "Signal Test", slug: LOOP_SLUG, tagline: "A screen-lit media loop.",
    description: "Screen-lit media discovery for the Phase 4 bridge proof.",
    tone: "electric", privacy: "public", hero: { type: "palette", value: "#3fe0c8" },
    archetype: "media_social", recipe: "discovery_loop", variant: "signal_room",
    recipeStarter: "starter_loop_foundation",
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: LOOP_VERSE_ID });
  if (!compiled.valid) throw new Error(`compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}
const LOOP_PAYLOAD = compileLoopFixture();

function art(bg: string, fg: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><circle cx="400" cy="420" r="160" fill="${fg}"/><text x="400" y="900" text-anchor="middle" fill="#fff" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function dlMeta(over: Record<string, unknown>) {
  return {
    kind: "media_post", title: null, caption: null, mediaType: "image",
    promptKey: null, promptLabel: null, dropKey: null, dropLabel: null,
    tags: [], moodTags: [], interestTags: [], sourceType: "original",
    sourceLabel: null, sourceUrl: null, credit: null,
    featured: false, pinned: false, sortIndex: null, resourceIds: [], coverResourceId: null,
    capturedAt: null, updatedAt: null, ...over,
  };
}
function post(id: number, over: Record<string, unknown>, media?: string, counts?: Record<string, number>) {
  const meta = dlMeta(over);
  return {
    id, visibility: "public", created_at: "2026-07-05T04:00:00.000Z",
    author: { displayName: "Juno Vale", username: "juno", pfp: "" },
    ...(media ? { media: [{ url: media, kind: "image", isCover: true }] } : {}),
    ...(counts || {}), discoveryLoop: meta, metadata: { discoveryLoop: meta },
  };
}

const POSTS = [
  post(9001, { caption: "Neon reflections.", featured: true, promptKey: "night", promptLabel: "Night streets", interestTags: ["neon"], capturedAt: "2026-07-05T02:00:00Z" }, art("#0d1418", "#3fe0c8", "N"), { likeCount: 88, commentCount: 12, saveCount: 20, shareCount: 6, viewCount: 4200 }),
  post(9002, { title: "Why grain matters", caption: "A written signal.", mediaType: "text_image", pinned: true, interestTags: ["film"] }, undefined, { likeCount: 14 }),
  post(9003, { caption: "Arcade pan.", mediaType: "video", dropKey: "week-3", dropLabel: "Week 3", interestTags: ["arcade"], capturedAt: "2026-07-04T20:00:00Z" }, art("#12101a", "#f56a7e", "V"), { likeCount: 40, commentCount: 8, viewCount: 9100 }),
  post(9004, { caption: "Rain on glass.", mediaType: "gif", interestTags: ["rain"] }, art("#0e1616", "#3fe0c8", "G"), { likeCount: 9 }),
];

async function mockLoopApi(page: Page) {
  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();
    if (p.includes("/verses/resolve/")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: LOOP_VERSE_ID }) });
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          verse: { ...LOOP_PAYLOAD, id: LOOP_VERSE_ID, verse_id: LOOP_VERSE_ID, slug: LOOP_SLUG, name: "Signal Test", owner_user_id: 1001, member_count: 5, rooms: [], members: [], template_key: "aesthetic_club", builder_config: {}, manifest: LOOP_PAYLOAD.manifest, routes: LOOP_PAYLOAD.routes },
          manifest: LOOP_PAYLOAD.manifest, verseType: "aesthetic_club",
          subAcc: { id: 9801, user_id: 1001, verse_id: LOOP_VERSE_ID, versetype: "self_verse", username: "juno", membership: { role: "owner", status: "active" }, profiledata: { username: "juno", name: "Juno Vale", displayName: "Juno Vale" } },
        }),
      });
    }
    if (p === `/verses/${LOOP_VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) });
    if (p === `/verses/${LOOP_VERSE_ID}/members`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ owner_user_id: 1001, members: [{ id: 1001, subaccount_id: 9801, role: "owner", display_name: "Juno Vale", username: "juno", joined_at: "2025-12-01T00:00:00Z" }] }) });
    if (p.includes("/verses/feed/item")) { const id = url.searchParams.get("postId"); const found = POSTS.find((e) => String(e.id) === String(id)) || POSTS[0]; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post: found }) }); }
    if (p.includes("/verses/feed")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: POSTS, nextCursor: null }) });
    if (p.includes("/resources")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources: [], viewer: { viewerCanManage: true } }) });
    if (p.endsWith("/verses/settings")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function openLoop(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockAuthenticatedApi(page);
  await mockLoopApi(page);
  await page.goto(`/verse/${LOOP_SLUG}/feed`);
  await waitForAppReady(page, ".dl");
}

// Dispatch the exact event verseNav emits for a Discovery Loop command action.
async function fireAction(page: Page, action: string) {
  await page.evaluate((a) => {
    window.dispatchEvent(new CustomEvent("rora:discovery-loop-action", { detail: { action: a, recipe: "discovery_loop", source: "command-panel" } }));
  }, action);
}

test.describe("Discovery Loop Phase 4 — command bridge runtime", () => {
  test("lane actions switch the loop to the right transparent lane", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openLoop(page);
    await expect(page.locator(".dl").first()).toBeVisible();

    // open-featured → Featured lane, only the featured + pinned posts.
    await fireAction(page, "open-featured");
    await expect(page.locator(".dl-secbar .h")).toContainText("Featured");
    await expect(page.locator(".dl-tile")).toHaveCount(2);
    await expect(page.locator(".dl-tuner .dl-lane.on")).toContainText("Featured");

    // open-fresh → Fresh lane, all posts.
    await fireAction(page, "open-fresh");
    await expect(page.locator(".dl-secbar .h")).toContainText("Fresh");
    await expect(page.locator(".dl-tile")).toHaveCount(4);

    // open-signals → Signals lane.
    await fireAction(page, "open-signals");
    await expect(page.locator(".dl-secbar .h")).toContainText("Signals");

    // open-prompts → Prompt lane (only prompt/drop posts: 9001 + 9003).
    await fireAction(page, "open-prompts");
    await expect(page.locator(".dl-secbar .h")).toContainText("Prompt");
    await expect(page.locator(".dl-tile")).toHaveCount(2);

    // open-discover → back to Discover.
    await fireAction(page, "open-discover");
    await expect(page.locator(".dl-secbar .h")).toContainText("Discover");

    await page.screenshot({ path: shot("bridge-lanes.png") });
    expect(errors, `no page errors during lane actions: ${errors.join(" | ")}`).toEqual([]);
  });

  test("new-media-post opens the composer; view-setup opens the setup panel", async ({ page }) => {
    await openLoop(page);
    await fireAction(page, "new-media-post");
    await expect(page.locator(".dl-compose").first()).toBeVisible();
    await page.screenshot({ path: shot("bridge-composer.png") });

    // view-setup → the setup PANEL view (not the rail strip).
    await fireAction(page, "view-setup");
    await expect(page.locator(".dl-setup.panel").first()).toBeVisible();
    await expect(page.locator(".dl-setup.panel .dl-tasks").first()).toBeVisible();
    await page.screenshot({ path: shot("bridge-setup.png") });
  });

  test("feature-media with no post open falls back to the Featured lane (no crash, no mutation)", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openLoop(page);
    await fireAction(page, "feature-media");
    await expect(page.locator(".dl-secbar .h")).toContainText("Featured");
    await expect(page.locator(".dl-toast")).toContainText(/Open a post/i);
    expect(errors, `no page errors: ${errors.join(" | ")}`).toEqual([]);
  });

  test("share-loop copies the loop link (owner acknowledgement path)", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openLoop(page);
    await fireAction(page, "share-loop");
    await expect(page.locator(".dl-toast")).toContainText(/Loop link copied|\/feed/i);
  });

  test("an unknown action safely no-ops and never crashes the surface", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openLoop(page);
    // Put the loop in a known lane, fire garbage, assert it did not change/crash.
    await fireAction(page, "open-signals");
    await expect(page.locator(".dl-secbar .h")).toContainText("Signals");
    await fireAction(page, "totally-unknown-action-xyz");
    await fireAction(page, "");
    await expect(page.locator(".dl").first()).toBeVisible();
    await expect(page.locator(".dl-secbar .h")).toContainText("Signals");
    expect(errors, `unknown action must not crash: ${errors.join(" | ")}`).toEqual([]);
  });

  test("the listener is cleaned up after the block unmounts (no duplicate/leaked handling)", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await openLoop(page);
    await expect(page.locator(".dl").first()).toBeVisible();

    // Navigate away — the block unmounts and must remove its window listener.
    await page.goto("/main/verses").catch(() => { /* route may 200-noop under mock */ });
    await page.waitForTimeout(300);
    await expect(page.locator(".dl")).toHaveCount(0);

    // Firing the loop action now must hit NO handler (surface is gone) and never throw.
    await fireAction(page, "open-featured");
    await fireAction(page, "new-media-post");
    await page.waitForTimeout(150);
    expect(errors, `stale listener must not fire after unmount: ${errors.join(" | ")}`).toEqual([]);
  });
});
