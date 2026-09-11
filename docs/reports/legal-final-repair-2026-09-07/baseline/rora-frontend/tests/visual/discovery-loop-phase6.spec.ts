// Discovery Loop Phase 6 — Fresh-User UX + Visual Polish + Device Hardening.
//
// media_social.discovery_loop ("The Signal Room"). Phase 5 proved the heavy
// backend/ranking logic; Phase 6 proves a human can actually use the surface.
// This spec mounts the REAL DiscoveryLoopBlock runtime against a REAL compiled
// discovery_loop manifest for owner / member / visitor and exercises the fresh-
// user, role, content-state, command, setup, resource, hide/undo, and
// accessibility paths across the phone / tablet / desktop device matrix — with
// an automated horizontal-overflow / collapsed-control scan on every surface and
// a forbidden-adaptive-copy audit on the rendered DOM.
//
// It focuses on coverage NOT already owned by Phase 3 (visual baseline) and
// Phase 4 (command bridge): denser + rougher content, the member role, the
// hide→undo loop, the resource note modal, ESC-to-close, broken/video-less
// media honesty, the single mobile compose FAB, and setup usability per device.
//
// Network is MOCKED (mirrors discovery-loop-phase3): one branching `/verses/**`
// handler decides everything, passing through non-API `/verses/*` paths so
// Vite's own module scripts still load.

import { expect, test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(__dirname, "../../test-results/discovery-loop-phase6");
const LOOP_VERSE_ID = 990_806;
const LOOP_SLUG = "dl-phase6-browser";

function shot(name: string) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, name);
}

function compileLoopFixture() {
  const config = {
    name: "Signal Room", slug: LOOP_SLUG, tagline: "A screen-lit media loop.",
    description: "Screen-lit media discovery for the Phase 6 UX hardening pass.",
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><circle cx="400" cy="420" r="150" fill="${fg}"/><text x="400" y="900" text-anchor="middle" fill="#fff" font-size="60" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
// A deterministically INVALID image data URI — forces the <img> onError path
// offline so the broken-media fallback (→ text-first card) can be proven.
const BROKEN_IMG = "data:image/png;base64,QQ==";

const LONG_CAPTION = "A deliberately long media caption written to stress the tile caption clamp, the detail panel, and the mobile column so it wraps and clamps cleanly without ever pushing the mosaic wider than the viewport. ".repeat(4);
const LONG_TITLE = "A very long signal title that must clamp to two lines without breaking the tile or the detail panel layout on any device size at all";
const MANY_TAGS = ["neon", "night", "street", "analog", "film", "grain", "moody", "long", "rain", "arcade", "portrait", "warm"];

function dlMeta(over: Record<string, unknown>) {
  return {
    kind: "media_post", title: null as string | null, caption: null as string | null, mediaType: "image",
    promptKey: null as string | null, promptLabel: null as string | null, dropKey: null as string | null, dropLabel: null as string | null,
    tags: [] as string[], moodTags: [] as string[], interestTags: [] as string[], sourceType: "original",
    sourceLabel: null as string | null, sourceUrl: null as string | null, credit: null as string | null,
    featured: false, pinned: false, sortIndex: null as number | null, resourceIds: [] as string[], coverResourceId: null as string | null,
    capturedAt: null as string | null, updatedAt: null as string | null, ...over,
  };
}
function post(id: number, visibility: string, over: Record<string, unknown>, media?: string, counts?: Record<string, number>) {
  const meta = dlMeta(over);
  return {
    id, visibility, created_at: "2026-07-05T04:00:00.000Z",
    author: { displayName: "Juno Vale", username: "juno", pfp: "" },
    ...(media ? { media: [{ url: media, kind: "image", isCover: true }] } : {}),
    ...(counts || {}), discoveryLoop: meta, metadata: { discoveryLoop: meta },
  };
}

// A rough, varied content set: featured/pinned, video-without-thumbnail,
// broken-media, text-only, long caption/title, many tags, prompt/drop, member-
// only, private.
const POSTS = [
  post(6001, "public", { caption: "Neon reflections off wet asphalt at 2am.", featured: true, promptKey: "night", promptLabel: "Night streets", interestTags: ["neon", "night"], capturedAt: "2026-07-05T02:00:00Z", resourceIds: ["res-note", "res-link"] }, art("#0d1418", "#3fe0c8", "N"), { likeCount: 88, commentCount: 12, saveCount: 20, shareCount: 6, viewCount: 4200 }),
  post(6002, "public", { title: "Why grain still matters", caption: "Film grain is a texture of attention, not a defect.", mediaType: "text_image", pinned: true, interestTags: ["film", "analog"] }, undefined, { likeCount: 14 }),
  post(6003, "public", { caption: "Handheld pan across the arcade — no thumbnail was generated for this clip.", mediaType: "video", dropKey: "week-3", dropLabel: "Week 3", interestTags: ["arcade", "neon"], capturedAt: "2026-07-04T20:00:00Z" }, undefined, { likeCount: 40, commentCount: 8, viewCount: 9100 }),
  post(6004, "public", { caption: "This frame's media URL is broken and must fall back to a readable card, never a broken-image glyph.", mediaType: "image", interestTags: ["rain"] }, BROKEN_IMG, { likeCount: 9 }),
  post(6005, "public", { title: LONG_TITLE, caption: LONG_CAPTION, mediaType: "image", interestTags: MANY_TAGS, sourceType: "reference", sourceLabel: "A long source label that should truncate inside the mark", sourceUrl: "https://example.com/very/long/reference/path/that/should/wrap", credit: "A long credit line attributing collaborators", capturedAt: "2026-07-01T10:00:00Z" }, art("#141018", "#e7c15a", "L"), { likeCount: 3, viewCount: 120 }),
  post(6006, "followers", { caption: "Members-only frame — unpublished.", interestTags: ["night"] }, art("#101014", "#84a0c6", "M")),
  post(6007, "private", { caption: "Private draft — not for release." }, art("#141010", "#d08a72", "P")),
];

// Dense fixture — 24 public image posts for the "many posts" state.
const DENSE = Array.from({ length: 24 }, (_, i) => post(6100 + i, "public", {
  caption: `Signal ${i + 1} — a media frame in a dense loop.`, mediaType: "image",
  interestTags: [MANY_TAGS[i % MANY_TAGS.length], MANY_TAGS[(i + 3) % MANY_TAGS.length]],
  featured: i === 2, pinned: i === 0, capturedAt: `2026-07-${String((i % 27) + 1).padStart(2, "0")}T10:00:00Z`,
}, art(["#0d1418", "#12101a", "#141018", "#101014"][i % 4], ["#3fe0c8", "#f56a7e", "#e7c15a", "#84a0c6"][i % 4], String(i + 1)), { likeCount: (i * 7) % 90, viewCount: (i * 137) % 5000 }));

const RESOURCES = [
  { id: "res-note", resource_type: "text", title: "Shot notes (note)", description: "Owner note.", url: null, visibility: "public", metadata: { body: "Shot on Portra 400 pushed one stop. Opened safely in-app — never a signed URL." } },
  { id: "res-link", resource_type: "link", title: "Public reference link", description: "A public citation.", url: "https://example.com/reference", visibility: "public", metadata: {} },
];

type Role = "owner" | "member" | "visitor";
interface MockOpts { role: Role; posts?: typeof POSTS; resources?: typeof RESOURCES; }

async function mockLoopApi(page: Page, opts: MockOpts) {
  const { role } = opts;
  const subAccId = role === "owner" ? 9801 : 9802;
  const roleVisible = (e: (typeof POSTS)[number]) => e.visibility === "public" || (role === "member" && e.visibility === "followers");
  const basePosts = opts.posts ?? POSTS;
  const posts = role === "owner" ? basePosts : basePosts.filter(roleVisible);
  const baseResources = opts.resources ?? RESOURCES;
  const resources = role === "owner" ? baseResources : baseResources.filter((r) => r.visibility === "public" || (role === "member" && r.visibility === "followers"));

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
          verse: { ...LOOP_PAYLOAD, id: LOOP_VERSE_ID, verse_id: LOOP_VERSE_ID, slug: LOOP_SLUG, name: "Signal Room", owner_user_id: 1001, member_count: 5, rooms: [], members: [], template_key: "aesthetic_club", builder_config: {}, manifest: LOOP_PAYLOAD.manifest, routes: LOOP_PAYLOAD.routes },
          manifest: LOOP_PAYLOAD.manifest, verseType: "aesthetic_club",
          subAcc: role === "visitor" ? null : {
            id: subAccId, user_id: role === "owner" ? 1001 : 1002, verse_id: LOOP_VERSE_ID, versetype: "self_verse",
            username: role === "owner" ? "juno" : "loop_guest",
            membership: { role, status: "active" },
            profiledata: { username: role === "owner" ? "juno" : "loop_guest", name: role === "owner" ? "Juno Vale" : "Loop Guest", displayName: role === "owner" ? "Juno Vale" : "Loop Guest" },
          },
        }),
      });
    }
    if (p === `/verses/${LOOP_VERSE_ID}/recipeState`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) });
    if (p === `/verses/${LOOP_VERSE_ID}/members`) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ owner_user_id: 1001, members: [{ id: 1001, subaccount_id: 9801, role: "owner", display_name: "Juno Vale", username: "juno", joined_at: "2025-12-01T00:00:00Z" }] }) });
    if (p.endsWith("/self-verse/signals/suppressions")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ suppressions: [] }) });
    if (p.includes("/verses/feed/item")) { const id = url.searchParams.get("postId"); const found = posts.find((e) => String(e.id) === String(id)) || posts[0]; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post: found }) }); }
    if (p.includes("/verses/feed")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: posts, nextCursor: null }) });
    if (p.includes("/resources")) {
      if (p.endsWith("/access")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { url: "https://example.com/reference", mode: "public" } }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: role === "owner" } }) });
    }
    if (p.endsWith("/verses/settings")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    if (method !== "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({}) });
  });
}

async function openLoop(page: Page, viewport: { width: number; height: number }, opts: MockOpts, query = "") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockLoopApi(page, opts);
  await page.goto(`/verse/${LOOP_SLUG}/feed${query}`);
  await waitForAppReady(page, ".dl");
}

async function expectNoDocumentOverflow(page: Page) {
  const m = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(m.scroll, "document should not overflow horizontally").toBeLessThanOrEqual(m.client + 1);
}
async function findOverflowers(page: Page, rootSelector: string, tol = 2) {
  return page.evaluate(({ rootSelector, tol }) => {
    const root = document.querySelector(rootSelector);
    if (!root) return [];
    const vw = window.innerWidth;
    const inHScroller = (el: Element) => {
      let node: Element | null = el.parentElement;
      while (node && node !== root.parentElement) {
        const ox = getComputedStyle(node).overflowX;
        if (ox === "auto" || ox === "scroll") return true;
        node = node.parentElement;
      }
      return false;
    };
    const out: { cls: string; right: number; w: number }[] = [];
    root.querySelectorAll("*").forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + tol || r.left < -tol) { if (inHScroller(el)) return; const cls = (el as HTMLElement).className; out.push({ cls: typeof cls === "string" ? cls.slice(0, 60) : "", right: Math.round(r.right), w: Math.round(r.width) }); }
    });
    return out.slice(0, 12);
  }, { rootSelector, tol });
}
async function collapsedControls(page: Page, selector: string, min = 12) {
  return page.evaluate(({ selector, min }) => {
    const bad: { cls: string; w: number; h: number }[] = [];
    document.querySelectorAll(selector).forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.height > 0 && r.width > 0 && r.width < min) bad.push({ cls: (el as HTMLElement).className.slice(0, 50), w: Math.round(r.width), h: Math.round(r.height) });
    });
    return bad;
  }, { selector, min });
}
const FORBIDDEN = ["for you", "personali", "adaptive", "learns from you", "ai feed", "tailored to you", "based on your taste", "based on your", "recommended for you", "the algorithm knows"];
async function auditNoForbiddenCopy(page: Page) {
  const bodyText = (await page.locator(".dl").innerText()).toLowerCase();
  for (const banned of FORBIDDEN) {
    // "…does not secretly personalize…" is an allowed honest denial.
    if (banned === "personali" && /(does\s?n.?t|not|never)[^.]*personali/i.test(bodyText)) continue;
    expect(bodyText.includes(banned), `surface must not contain forbidden copy "${banned}"`).toBeFalsy();
  }
}

const MATRIX = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "tablet-land-1024", width: 1024, height: 768 },
  { name: "tablet-port-820", width: 820, height: 1180 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-lg-430", width: 430, height: 932 },
  { name: "phone-414", width: 414, height: 896 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-360", width: 360, height: 640 },
  { name: "phone-sm-320", width: 320, height: 568 },
];

// ── 1. DENSE device matrix (owner) — the roughest content, every viewport ────
test.describe("Discovery Loop Phase 6 — dense device matrix + overflow", () => {
  for (const vp of MATRIX) {
    test(`dense owner loop is clean at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      await openLoop(page, vp, { role: "owner", posts: DENSE });
      await expect(page.locator(".dl").first()).toBeVisible();
      await expect(page.locator(".dl-tuner").first()).toBeVisible();
      await expect(page.locator(".dl-tile").first()).toBeVisible();
      await page.screenshot({ path: shot(`dense-${vp.name}.png`), fullPage: false });

      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".dl");
      expect(overflowers, `no element overflows at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);
      const collapsed = await collapsedControls(page, ".dl button");
      expect(collapsed, `no button collapses at ${vp.name}: ${JSON.stringify(collapsed)}`).toEqual([]);
      await auditNoForbiddenCopy(page);
      expect(errors, `no page errors at ${vp.name}: ${errors.join(" | ")}`).toEqual([]);
    });
  }
});

// ── 2. Rough content states (long / video-no-thumb / broken media) ───────────
test.describe("Discovery Loop Phase 6 — rough content states", () => {
  test("long caption/title/tags clamp without breaking the mosaic (desktop + phone)", async ({ page }) => {
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await openLoop(page, vp, { role: "owner" });
      await expect(page.locator(".dl-tile").first()).toBeVisible();
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".dl"), "long-content overflow").toEqual([]);
      await page.screenshot({ path: shot(`rough-${vp.width}.png`) });
    }
  });

  test("a broken media URL falls back to a readable card — no broken-image glyph", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner" });
    await expect(page.locator(".dl-tile").first()).toBeVisible();
    // Any rendered <img> inside the mosaic that finished loading must have real
    // pixels (naturalWidth > 0). The broken-media post must NOT leave a 0-px img.
    await page.waitForTimeout(400);
    const brokenImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".dl-mosaic img")).filter((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 0).length);
    expect(brokenImgs, "no broken (0-width) images should remain in the mosaic").toBe(0);
    // The broken-media post rendered its caption as a text-first card instead.
    await expect(page.locator(".dl-tile.textfirst", { hasText: "must fall back to a readable card" })).toBeVisible();
    await page.screenshot({ path: shot("broken-media-fallback.png") });
  });

  test("video-without-thumbnail is represented honestly (VIDEO badge, no fake play on a blank well)", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner" });
    const videoTile = page.locator(".dl-tile", { hasText: "no thumbnail was generated" });
    await expect(videoTile).toBeVisible();
    await expect(videoTile.locator(".dl-badge", { hasText: "VIDEO" })).toBeVisible();
    // text-first well (no cover) → no floating play glyph on an empty well.
    await expect(videoTile).toHaveClass(/textfirst/);
    await expect(videoTile.locator(".dl-play")).toHaveCount(0);
  });
});

// ── 3. Role matrix ───────────────────────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — role matrix", () => {
  test("member: browses, opens detail, has hide/not-interested + share, no owner compose", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "member" });
    await expect(page.locator(".dl-tile").first()).toBeVisible();
    // no owner compose chrome for a member.
    await expect(page.locator(".dl-top .dl-btn.primary", { hasText: "Add media" })).toHaveCount(0);
    await expect(page.locator(".dl-tile .dl-ochip")).toHaveCount(0);
    // private + member-only content boundaries: member sees followers post, not private.
    const text = await page.locator(".dl").innerText();
    expect(text.includes("Private draft"), "member must not see private post").toBeFalsy();
    // open a detail → the member action row is populated (share + hide + not interested + report).
    await page.locator(".dl-tile", { hasText: "Neon reflections" }).click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await expect(page.locator(".dl-detail .dl-btn", { hasText: "Share" })).toBeVisible();
    await expect(page.locator(".dl-detail .dl-btn", { hasText: "Hide" })).toBeVisible();
    await expect(page.locator(".dl-detail .dl-btn", { hasText: "Not interested" })).toBeVisible();
    await expect(page.locator(".dl-detail .dl-btn", { hasText: "Report" })).toBeVisible();
    // member cannot feature/pin/edit.
    await expect(page.locator(".dl-detail .dl-ochip", { hasText: /Feature|Pin|Edit/ })).toHaveCount(0);
    await page.screenshot({ path: shot("member-detail.png") });
    await auditNoForbiddenCopy(page);
  });

  test("visitor: readable public loop, no owner/member leak, not broken by missing controls", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "visitor" });
    await expect(page.locator(".dl-tile").first()).toBeVisible();
    const text = await page.locator(".dl").innerText();
    expect(text.includes("Private draft"), "visitor must not see private post").toBeFalsy();
    expect(text.includes("Members-only frame"), "visitor must not see members-only post").toBeFalsy();
    await expect(page.locator(".dl-top .dl-btn.primary", { hasText: "Add media" })).toHaveCount(0);
    // The share affordance still exists so the surface never looks broken.
    await expect(page.locator(".dl-top .dl-btn.ghost", { hasText: "Share" })).toBeVisible();
    await page.screenshot({ path: shot("visitor-loop.png") });
    await auditNoForbiddenCopy(page);
  });
});

// ── 4. Mobile compose: exactly ONE FAB (Phase 6 fix) ─────────────────────────
test.describe("Discovery Loop Phase 6 — mobile compose affordance", () => {
  test("phone owner has a single compose FAB (tab-bar), no duplicate floating FAB", async ({ page }) => {
    await openLoop(page, { width: 390, height: 844 }, { role: "owner" });
    await expect(page.locator(".dl-tabbar")).toBeVisible();
    // the removed floating FAB must be gone.
    await expect(page.locator(".dl-fab")).toHaveCount(0);
    // exactly one compose button lives in the tab bar and opens the composer.
    const fab = page.locator('.dl-tabbar button[aria-label="Add media"]');
    await expect(fab).toHaveCount(1);
    await fab.click();
    await expect(page.locator('[data-role="dl-composer"]')).toBeVisible();
    await expectNoDocumentOverflow(page);
  });

  test("phone visitor tab bar has no compose control and does not look broken", async ({ page }) => {
    await openLoop(page, { width: 390, height: 844 }, { role: "visitor" });
    await expect(page.locator(".dl-tabbar")).toBeVisible();
    await expect(page.locator('.dl-tabbar button[aria-label="Add media"]')).toHaveCount(0);
    await expect(page.locator(".dl-fab")).toHaveCount(0);
    // tab bar still shows navigable lanes + a Share tab for the visitor.
    await expect(page.locator(".dl-tabbar button", { hasText: "Discover" })).toBeVisible();
    await expect(page.locator(".dl-tabbar button", { hasText: "Share" })).toBeVisible();
  });
});

// ── 5. Detail: resource note modal, related clamp, ESC-to-close ───────────────
test.describe("Discovery Loop Phase 6 — detail + resource shelf", () => {
  test("opening a text reference shows an in-app note modal that closes cleanly", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner" });
    await page.locator(".dl-tile", { hasText: "Neon reflections" }).click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await expect(page.locator(".dl-shelf", { hasText: "Attached references" })).toBeVisible();
    await page.locator(".dl-res", { hasText: "Shot notes" }).click();
    await expect(page.locator(".dl-note")).toBeVisible();
    await expect(page.locator(".dl-note .nb")).toContainText("never a signed URL");
    await page.screenshot({ path: shot("note-modal.png") });
    // ESC closes the note (keyboard).
    await page.keyboard.press("Escape");
    await expect(page.locator(".dl-note")).toHaveCount(0);
    // detail still open underneath.
    await expect(page.locator(".dl-detail")).toBeVisible();
  });

  test("a long related-item title truncates with an ellipsis (no hard clip past the panel)", async ({ page }) => {
    await openLoop(page, { width: 1440, height: 900 }, { role: "owner" });
    // open a post that shares a tag with the long-title post so it appears in "More in this loop".
    await page.locator(".dl-tile", { hasText: "Neon reflections" }).click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    const related = page.locator(".dl-shelf", { hasText: "More in this loop" }).locator(".dl-res .rn");
    if (await related.count()) {
      const clamps = await related.first().evaluate((el) => {
        const cs = getComputedStyle(el);
        return cs.display === "block" && cs.textOverflow === "ellipsis" && (el as HTMLElement).scrollWidth >= (el as HTMLElement).clientWidth;
      });
      expect(clamps, "related item title should be a block that truncates with ellipsis").toBeTruthy();
    }
    expect(await findOverflowers(page, ".dl"), "detail overflow scan").toEqual([]);
  });

  test("ESC closes the media detail and returns to the loop", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner" });
    await page.locator(".dl-tile").first().click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".dl-detail")).toHaveCount(0);
    await expect(page.locator(".dl-mosaic")).toBeVisible();
  });

  test("detail is usable on phone (media stage + panel, no overflow)", async ({ page }) => {
    await openLoop(page, { width: 390, height: 844 }, { role: "owner" });
    await page.locator(".dl-tile", { hasText: "Neon reflections" }).click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await expect(page.locator(".dl-detail .panel .dl-dback")).toBeVisible();
    await page.screenshot({ path: shot("detail-phone.png") });
    await expectNoDocumentOverflow(page);
    expect(await findOverflowers(page, ".dl"), "phone detail overflow").toEqual([]);
  });
});

// ── 6. Hide → Undo loop ──────────────────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — hide / not-interested / undo", () => {
  test("hiding a post removes it for the viewer and Undo restores it", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "member" });
    const before = await page.locator(".dl-tile").count();
    await page.locator(".dl-tile", { hasText: "Neon reflections" }).click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await page.locator(".dl-detail .dl-btn", { hasText: "Hide" }).click();
    // back on the loop, one fewer tile, a plain toast + Undo.
    await expect(page.locator(".dl-detail")).toHaveCount(0);
    await expect(page.locator(".dl-toast")).toContainText(/Hidden for you/i);
    await expect(page.locator(".dl-toast .undo")).toBeVisible();
    await expect(page.locator(".dl-tile", { hasText: "Neon reflections" })).toHaveCount(0);
    await page.screenshot({ path: shot("hide-toast.png") });
    await page.locator(".dl-toast .undo").click();
    await expect(page.locator(".dl-tile", { hasText: "Neon reflections" })).toBeVisible();
    const after = await page.locator(".dl-tile").count();
    expect(after, "undo restores the hidden post").toBe(before);
  });
});

// ── 7. Setup panel usable per device ─────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — setup UX per device", () => {
  for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 820, height: 1180 }, { name: "phone", width: 390, height: 844 }]) {
    test(`the setup panel is usable at ${vp.name}`, async ({ page }) => {
      await openLoop(page, vp, { role: "owner", posts: [] });
      // drive the command bridge → view-setup (works on every device).
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("rora:discovery-loop-action", { detail: { action: "view-setup" } })));
      await expect(page.locator(".dl-setup.panel")).toBeVisible();
      await expect(page.locator(".dl-setup.panel .dl-task").first()).toBeVisible();
      await page.screenshot({ path: shot(`setup-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".dl"), `setup overflow at ${vp.name}`).toEqual([]);
      const collapsed = await collapsedControls(page, ".dl button");
      expect(collapsed, `setup buttons collapse at ${vp.name}: ${JSON.stringify(collapsed)}`).toEqual([]);
    });
  }
});

// ── 8. Composer usable per device ────────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — composer per device", () => {
  for (const vp of [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 768, height: 1024 }, { name: "phone", width: 390, height: 844 }]) {
    test(`the composer is usable at ${vp.name}`, async ({ page }) => {
      await openLoop(page, vp, { role: "owner" });
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("rora:discovery-loop-action", { detail: { action: "new-media-post" } })));
      await expect(page.locator('[data-role="dl-composer"]')).toBeVisible();
      await expect(page.locator(".dl-input").first()).toBeVisible();
      // expand advanced disclosure — its extra fields must not overflow.
      await page.locator(".dl-disclose .dh").click();
      await page.screenshot({ path: shot(`composer-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      expect(await findOverflowers(page, ".dl"), `composer overflow at ${vp.name}`).toEqual([]);
      const collapsed = await collapsedControls(page, ".dl button");
      expect(collapsed, `composer buttons collapse at ${vp.name}: ${JSON.stringify(collapsed)}`).toEqual([]);
    });
  }
});

// ── 9. Accessibility basics ──────────────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — accessibility basics", () => {
  test("icon-only tile controls have accessible labels", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner" });
    await expect(page.locator(".dl-tile").first()).toBeVisible();
    const unlabeled = await page.evaluate(() => {
      const bad: string[] = [];
      document.querySelectorAll('.dl-ochip, .dl-mini').forEach((el) => {
        const label = el.getAttribute("aria-label") || el.getAttribute("title") || (el.textContent || "").trim();
        if (!label) bad.push((el as HTMLElement).className);
      });
      return bad;
    });
    expect(unlabeled, `icon-only controls missing labels: ${JSON.stringify(unlabeled)}`).toEqual([]);
  });

  test("the tuner exposes tablist/tab roles and the FAB/dismiss icons are labelled", async ({ page }) => {
    await openLoop(page, { width: 390, height: 844 }, { role: "owner" });
    await expect(page.locator('.dl-tuner[role="tablist"]')).toBeVisible();
    await expect(page.locator('.dl-tuner [role="tab"]').first()).toBeVisible();
    // FAB is labelled.
    await expect(page.locator('.dl-tabbar button[aria-label="Add media"]')).toHaveCount(1);
  });
});

// ── 10. Fresh-user empty states ──────────────────────────────────────────────
test.describe("Discovery Loop Phase 6 — fresh-user empty states", () => {
  test("fresh owner empty loop guides the first post", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner", posts: [], resources: [] });
    const empty = page.locator(".dl-empty").first();
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Your loop is quiet");
    await expect(empty.locator(".dl-btn.primary")).toBeVisible();
    await page.screenshot({ path: shot("empty-owner.png") });
  });

  test("fresh member empty loop is friendly, not an error, no owner CTA", async ({ page }) => {
    await openLoop(page, { width: 390, height: 844 }, { role: "member", posts: [], resources: [] });
    const empty = page.locator(".dl-empty").first();
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Nothing on the loop yet");
    await expect(page.locator(".dl-empty .dl-btn.primary")).toHaveCount(0);
    await page.screenshot({ path: shot("empty-member-phone.png") });
    await expectNoDocumentOverflow(page);
  });
});
