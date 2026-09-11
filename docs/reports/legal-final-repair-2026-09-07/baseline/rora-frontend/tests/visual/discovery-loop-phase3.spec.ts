// Discovery Loop Phase 3 — Frontend Product Surface visual proof.
//
// media_social.discovery_loop ("The Signal Room"). This spec mounts the REAL
// DiscoveryLoopBlock runtime against a REAL compiled discovery_loop manifest for
// owner / visitor and proves, with screenshots + an automated horizontal-overflow
// / collapsed-control scan on every surface:
//   1. the compiled /feed route renders the loop (NOT the generic feed shell),
//   2. device matrix (desktop / laptop / tablet / phone) paints the tuner,
//      mosaic, signal rail and channel rail cleanly with no overflow,
//   3. lanes are transparent (Discover/Featured/Fresh/Prompt/Signals/Tags),
//   4. a tile opens the Media Detail + the composer is usable,
//   5. empty / error states are intentional,
//   6. owner/visitor privacy (no private post leak, no owner chrome for visitor),
//   7. the honest "How this loop ranks" card is present with the no-personalize line.
//
// Network is MOCKED (mirrors collection-atlas-phase6): one branching `/verses/**`
// handler decides everything, passing through non-API `/verses/*` paths so Vite's
// own module scripts still load.

import { expect, test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.resolve(__dirname, "../../test-results/discovery-loop-phase3");

const LOOP_VERSE_ID = 990_801;
const LOOP_SLUG = "dl-phase3-browser";

function shot(name: string) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, name);
}

function compileLoopFixture() {
  const config = {
    name: "Neon Drift",
    slug: LOOP_SLUG,
    tagline: "A screen-lit media loop.",
    description: "Screen-lit media discovery — analog film, neon, night streets.",
    tone: "electric",
    privacy: "public",
    hero: { type: "palette", value: "#3fe0c8" },
    archetype: "media_social",
    recipe: "discovery_loop",
    variant: "signal_room",
    recipeStarter: "starter_loop_foundation",
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: LOOP_VERSE_ID });
  if (!compiled.valid) throw new Error(`Loop fixture compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`Loop fixture validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

const LOOP_PAYLOAD = compileLoopFixture();

function art(bg: string, fg: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><circle cx="400" cy="420" r="170" fill="none" stroke="${fg}" stroke-width="14"/><circle cx="400" cy="420" r="60" fill="${fg}"/><text x="400" y="900" text-anchor="middle" fill="#fff" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function dlMeta(over: Record<string, unknown>) {
  return {
    kind: "media_post",
    title: null as string | null, caption: null as string | null, mediaType: "image",
    promptKey: null as string | null, promptLabel: null as string | null,
    dropKey: null as string | null, dropLabel: null as string | null,
    tags: [] as string[], moodTags: [] as string[], interestTags: [] as string[],
    sourceType: "original", sourceLabel: null as string | null, sourceUrl: null as string | null, credit: null as string | null,
    featured: false, pinned: false, sortIndex: null as number | null,
    resourceIds: [] as string[], coverResourceId: null as string | null,
    capturedAt: null as string | null, updatedAt: null as string | null,
    ...over,
  };
}

const LONG_CAPTION = "A deliberately long media caption written to stress the tile caption clamp, the detail panel, and the mobile column so it wraps and clamps cleanly without ever pushing the mosaic wider than the viewport. ".repeat(4);

// post helper: sets BOTH the top-level projection (post.discoveryLoop) and the
// raw metadata mirror (post.metadata.discoveryLoop), exactly like the feed does.
function post(id: number, visibility: string, over: Record<string, unknown>, media?: string, counts?: Record<string, number>) {
  const meta = dlMeta(over);
  return {
    id, visibility, created_at: "2026-07-05T04:00:00.000Z",
    author: { displayName: "Juno Vale", username: "juno", pfp: "" },
    ...(media ? { media: [{ url: media, kind: "image", isCover: true }] } : {}),
    ...(counts || {}),
    discoveryLoop: meta,
    metadata: { discoveryLoop: meta },
  };
}

const POSTS = [
  // featured image, prompt + high signals
  post(9001, "public", {
    caption: "Neon reflections off wet asphalt at 2am.", mediaType: "image", featured: true,
    promptKey: "night-streets", promptLabel: "Night streets", interestTags: ["neon", "night", "street"],
    moodTags: ["moody"], sourceType: "original", credit: "J. Vale", capturedAt: "2026-07-05T02:00:00Z",
    resourceIds: ["res-link", "res-note"],
  }, art("#0d1418", "#3fe0c8", "N"), { likeCount: 88, commentCount: 12, saveCount: 20, shareCount: 6, viewCount: 4200 }),
  // pinned text-first (no media)
  post(9002, "public", {
    title: "Why grain still matters", caption: "Film grain is a texture of attention, not a defect. Filed to the loop as a written signal.",
    mediaType: "text_image", pinned: true, interestTags: ["film", "analog"], sourceType: "original",
  }, undefined, { likeCount: 14 }),
  // video with prompt (drop)
  post(9003, "public", {
    caption: "Handheld pan across the arcade.", mediaType: "video", dropKey: "week-3", dropLabel: "Week 3",
    interestTags: ["arcade", "neon"], sourceType: "original", capturedAt: "2026-07-04T20:00:00Z",
  }, art("#12101a", "#f56a7e", "V"), { likeCount: 40, commentCount: 8, viewCount: 9100 }),
  // gif, link source
  post(9004, "public", {
    caption: "Loop test — rain on glass.", mediaType: "gif", interestTags: ["rain"], sourceType: "link",
    sourceLabel: "example.com", sourceUrl: "https://example.com/rain",
  }, art("#0e1616", "#3fe0c8", "G"), { likeCount: 9, saveCount: 3 }),
  // long-content stress, many tags
  post(9005, "public", {
    title: "A very long signal title that must clamp to two lines without breaking the tile or the detail panel layout on any device",
    caption: LONG_CAPTION, mediaType: "image", interestTags: ["neon", "night", "street", "analog", "film", "grain", "moody", "long"],
    sourceType: "reference", sourceLabel: "A long source label that should truncate inside the mark", sourceUrl: "https://example.com/very/long/reference/path/that/should/wrap",
    credit: "A long credit line attributing collaborators", capturedAt: "2026-07-01T10:00:00Z",
  }, art("#141018", "#e7c15a", "L"), { likeCount: 3, viewCount: 120 }),
  // member-only
  post(9006, "followers", {
    caption: "Members-only frame — unpublished.", mediaType: "image", interestTags: ["night"], sourceType: "original",
  }, art("#101014", "#84a0c6", "M")),
  // private
  post(9007, "private", {
    caption: "Private draft — not for release.", mediaType: "image", sourceType: "original",
  }, art("#141010", "#d08a72", "P")),
];

const RESOURCES = [
  { id: "res-note", resource_type: "text", title: "Shot notes (note)", description: "Owner-only note.", url: null, visibility: "owner_only", metadata: { body: "Shot on Portra 400 pushed one stop. Opened safely in-app — never a signed URL." } },
  { id: "res-link", resource_type: "link", title: "Public reference link", description: "A public citation.", url: "https://example.com/reference", visibility: "public", metadata: {} },
  { id: "res-pdf", resource_type: "pdf", title: "A Very Long Reference PDF Title That Must Truncate Or Wrap Without Blowing Out The Shelf Row Width On Any Device", description: "Long description.", url: null, visibility: "public", metadata: {} },
  { id: "res-img", resource_type: "image", title: "Reference plate scan", description: "Owner-only image.", url: null, visibility: "owner_only", metadata: {} },
];

type Role = "owner" | "member" | "visitor";
interface MockOpts { role: Role; posts?: typeof POSTS; resources?: typeof RESOURCES; feedError?: boolean; }

async function mockLoopApi(page: Page, opts: MockOpts) {
  const { role, feedError } = opts;
  const subAccId = role === "owner" ? 9801 : 9802;
  const roleVisible = (e: (typeof POSTS)[number]) =>
    e.visibility === "public" || (role === "member" && e.visibility === "followers");
  const basePosts = opts.posts ?? POSTS;
  const posts = role === "owner" ? basePosts : basePosts.filter(roleVisible);
  const baseResources = opts.resources ?? RESOURCES;
  const resources = role === "owner"
    ? baseResources
    : baseResources.filter((r) => r.visibility === "public" || (role === "member" && r.visibility === "followers"));

  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();

    if (!p.startsWith("/verses/")) return route.continue();

    if (p.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: LOOP_VERSE_ID }) });
    }
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          verse: {
            ...LOOP_PAYLOAD, id: LOOP_VERSE_ID, verse_id: LOOP_VERSE_ID, slug: LOOP_SLUG,
            name: "Neon Drift", owner_user_id: 1001, member_count: 5, rooms: [], members: [],
            template_key: "aesthetic_club", builder_config: {}, manifest: LOOP_PAYLOAD.manifest, routes: LOOP_PAYLOAD.routes,
          },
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
    if (p === `/verses/${LOOP_VERSE_ID}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) });
    }
    if (p === `/verses/${LOOP_VERSE_ID}/members`) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          owner_user_id: 1001,
          members: [
            { id: 1001, subaccount_id: 9801, role: "owner", display_name: "Juno Vale", username: "juno", joined_at: "2025-12-01T00:00:00Z" },
            { id: 1002, subaccount_id: 9802, role: "member", display_name: "Ada Member", username: "ada", joined_at: "2026-01-02T00:00:00Z" },
          ],
        }),
      });
    }
    if (p.includes("/verses/feed/item")) {
      const id = url.searchParams.get("postId");
      const found = posts.find((e) => String(e.id) === String(id)) || posts[0];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post: found }) });
    }
    if (p.includes("/verses/feed")) {
      if (feedError) {
        return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "The loop could not be tuned in right now." }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: posts, nextCursor: null }) });
    }
    if (p.includes("/resources")) {
      if (p.endsWith("/access")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { url: "https://example.com/reference", mode: "public" } }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: role === "owner" } }) });
    }
    if (p.endsWith("/verses/settings")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ settings: {} }) });
    }
    if (method !== "GET") {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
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
      if (r.right > vw + tol || r.left < -tol) {
        if (inHScroller(el)) return;
        const cls = (el as HTMLElement).className;
        out.push({ cls: typeof cls === "string" ? cls.slice(0, 60) : "", right: Math.round(r.right), w: Math.round(r.width) });
      }
    });
    return out.slice(0, 12);
  }, { rootSelector, tol });
}

async function collapsedControls(page: Page, selector: string, min = 12) {
  return page.evaluate(({ selector, min }) => {
    const bad: { cls: string; w: number; h: number }[] = [];
    document.querySelectorAll(selector).forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.height > 0 && r.width > 0 && r.width < min) {
        bad.push({ cls: (el as HTMLElement).className.slice(0, 50), w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    return bad;
  }, { selector, min });
}

const MATRIX = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-land-1024", width: 1024, height: 768 },
  { name: "tablet-port-820", width: 820, height: 1180 },
  { name: "phone-lg-430", width: 430, height: 932 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-sm-360", width: 360, height: 740 },
];

test.describe("Discovery Loop Phase 3 — device matrix + overflow scan", () => {
  for (const vp of MATRIX) {
    test(`owner loop renders cleanly at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      await openLoop(page, vp, { role: "owner" });

      // The compiled /feed route rendered the LOOP, not the generic feed shell.
      await expect(page.locator(".dl").first()).toBeVisible();
      await expect(page.locator(".dl-top .dl-idw .nm").first()).toContainText("Neon Drift");
      await expect(page.locator(".dl-tuner").first()).toBeVisible();
      await expect(page.locator(".dl-mosaic").first()).toBeVisible();
      await expect(page.locator(".dl-tile").first()).toBeVisible();

      // right signal rail on desktop; bottom tab bar on phone.
      if (vp.width >= 981) {
        await expect(page.locator(".dl-signalrail").first()).toBeVisible();
        await expect(page.locator(".dl-tabbar")).toBeHidden();
      } else if (vp.width <= 599) {
        await expect(page.locator(".dl-tabbar")).toBeVisible();
      }

      await page.screenshot({ path: shot(`loop-${vp.name}.png`), fullPage: false });

      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".dl");
      expect(overflowers, `no element should overflow the viewport at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);

      const collapsed = await collapsedControls(page, ".dl button");
      expect(collapsed, `no button should collapse at ${vp.name}: ${JSON.stringify(collapsed)}`).toEqual([]);
    });
  }
});

test.describe("Discovery Loop Phase 3 — transparent lanes + honest ranking", () => {
  test("all six lanes render and the honest ranking card is present", async ({ page }) => {
    await openLoop(page, { width: 1440, height: 900 }, { role: "owner" });
    const lanes = page.locator(".dl-tuner .dl-lane");
    await expect(lanes).toHaveCount(6);
    for (const label of ["Discover", "Featured", "Fresh", "Prompt", "Signals", "Tags"]) {
      await expect(page.locator(".dl-tuner .dl-lane", { hasText: label })).toBeVisible();
    }
    // "How this loop ranks" + the honest no-personalize line.
    const ranks = page.locator(".dl-ranks").first();
    await expect(ranks).toContainText("How this loop ranks");
    await expect(ranks).toContainText(/does(n.t| not) secretly personalize/i);
    // No forbidden adaptive copy anywhere on the surface.
    const bodyText = (await page.locator(".dl").innerText()).toLowerCase();
    for (const banned of ["for you", "tailored to you", "based on your taste", "learns from you", "ai feed", "recommended for you"]) {
      expect(bodyText.includes(banned), `surface must not contain "${banned}"`).toBeFalsy();
    }
    await page.screenshot({ path: shot("lanes-desktop.png") });

    // Featured lane shows only featured/pinned.
    await page.locator(".dl-tuner .dl-lane", { hasText: "Featured" }).click();
    await expect(page.locator(".dl-secbar .h")).toContainText("Featured");
    await expect(page.locator(".dl-tile")).toHaveCount(2);
    await page.screenshot({ path: shot("lane-featured-desktop.png") });
  });

  test("picking a tag filters the loop (Tags lane)", async ({ page }) => {
    await openLoop(page, { width: 1440, height: 900 }, { role: "owner" });
    await page.locator(".dl-signalrail .dl-ctag", { hasText: "neon" }).first().click();
    await expect(page.locator(".dl-secbar .h")).toContainText("#neon");
    await page.screenshot({ path: shot("lane-tags-neon-desktop.png") });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("Discovery Loop Phase 3 — detail + composer", () => {
  test("a tile opens the Media Detail with resource shelf", async ({ page }) => {
    await openLoop(page, { width: 1440, height: 900 }, { role: "owner" });
    await page.locator(".dl-tile").first().click();
    await expect(page.locator(".dl-detail")).toBeVisible();
    await expect(page.locator(".dl-detail .stage").first()).toBeVisible();
    await expect(page.locator(".dl-detail .panel .dl-shelf").first()).toBeVisible();
    await page.screenshot({ path: shot("detail-desktop.png") });
    await expectNoDocumentOverflow(page);
    const overflowers = await findOverflowers(page, ".dl");
    expect(overflowers, `detail: no overflow: ${JSON.stringify(overflowers)}`).toEqual([]);
  });

  test("focusPostId share landing opens the Media Detail (not generic post focus)", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "visitor" }, "?focusPostId=9001");
    await expect(page.locator(".dl-detail")).toBeVisible();
    await expect(page.locator(".dl-detail .panel")).toContainText("Neon reflections");
    // generic post focus must NOT take over.
    await expect(page.locator('[data-testid="post-focus"], .post-focus-block')).toHaveCount(0);
    await page.screenshot({ path: shot("focus-detail-visitor.png") });
  });

  for (const vp of [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "phone-390", width: 390, height: 844 },
  ]) {
    test(`composer is usable at ${vp.name}`, async ({ page }) => {
      await openLoop(page, vp, { role: "owner" });
      if (vp.width >= 600) {
        await page.locator(".dl-top .dl-btn.primary", { hasText: "Add media" }).click();
      } else {
        // Phone: the tab-bar's raised center button is the compose FAB (the
        // standalone floating .dl-fab was removed in Phase 6 to avoid a double CTA).
        await page.locator('.dl-tabbar button[aria-label="Add media"]').click();
      }
      await expect(page.locator('[data-role="dl-composer"]')).toBeVisible();
      await expect(page.locator(".dl-input").first()).toBeVisible();
      await page.screenshot({ path: shot(`composer-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      const collapsed = await collapsedControls(page, ".dl button");
      expect(collapsed, `composer buttons must not collapse: ${JSON.stringify(collapsed)}`).toEqual([]);
    });
  }
});

test.describe("Discovery Loop Phase 3 — empty / error / privacy", () => {
  test("owner empty loop is intentional", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner", posts: [], resources: [] });
    const empty = page.locator(".dl-empty").first();
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Your loop is quiet");
    await expect(empty.locator(".dl-btn.primary")).toBeVisible();
    await page.screenshot({ path: shot("empty-owner-desktop.png") });
    await expectNoDocumentOverflow(page);
  });

  test("visitor empty loop is safe (no owner CTA)", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "visitor", posts: [], resources: [] });
    const empty = page.locator(".dl-empty").first();
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Nothing on the loop yet");
    await expect(page.locator(".dl-empty .dl-btn.primary")).toHaveCount(0);
    await page.screenshot({ path: shot("empty-visitor-desktop.png") });
  });

  test("feed error state is intentional with retry", async ({ page }) => {
    await openLoop(page, { width: 1280, height: 800 }, { role: "owner", feedError: true });
    const err = page.locator(".dl-error");
    await expect(err).toBeVisible();
    await expect(err.locator(".dl-btn", { hasText: "Try again" })).toBeVisible();
    await page.screenshot({ path: shot("error-desktop.png") });
    await expectNoDocumentOverflow(page);
  });

  test("visitor sees only public posts + no owner chrome", async ({ page }) => {
    await openLoop(page, { width: 1440, height: 900 }, { role: "visitor" });
    await expect(page.locator(".dl-tile").first()).toBeVisible();
    // private + members-only captions must never render for a visitor.
    const text = await page.locator(".dl").innerText();
    expect(text.includes("Private draft"), "visitor must not see private post").toBeFalsy();
    expect(text.includes("Members-only frame"), "visitor must not see members-only post").toBeFalsy();
    // no owner compose affordances.
    await expect(page.locator(".dl-top .dl-btn.primary", { hasText: "Add media" })).toHaveCount(0);
    await expect(page.locator(".dl-fab")).toHaveCount(0);
    // owner feature/pin chips must not render on visitor tiles.
    await expect(page.locator(".dl-tile .dl-ochip")).toHaveCount(0);
    await page.screenshot({ path: shot("visitor-loop-desktop.png") });
  });
});
