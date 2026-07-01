// Showcase Wall Phase 5 browser acceptance smoke.
//
// A mocked-browser complement to the live Supabase proof
// (backend-logic/scripts/showcasePhase5RuntimeLiveProof.mjs). It mounts the
// REAL ShowcaseWallBlock runtime against a REAL compiled
// gallery_showcase.showcase_wall manifest, at desktop and phone widths, for
// owner / member / visitor roles — without a live authenticated session.
//
// Proves the Phase 3/4 frontend contract end-to-end in a browser:
//   - the .sw gallery surface renders (root, spine, masthead, picture rail,
//     setup strip, featured hero, wall grid of framed works, materials,
//     artist, caption bar) and the .sw-* stylesheet visibly applies
//   - a work card opens the Showcase Work View (not generic post focus)
//   - the Composer opens and gates create on title + image
//   - focusPostId opens the Work View directly
//   - owner controls are hidden for member/visitor, private works don't leak
//   - phone shows the bottom tab bar, hides the caption bar, no h-overflow

import { expect, test, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

const SHOWCASE_VERSE_ID = 990_601;
const SHOWCASE_SLUG = "showcase-phase5-browser";

function compileShowcaseFixture() {
  const config = {
    name: "Showcase Browser Proof",
    slug: SHOWCASE_SLUG,
    tagline: "A gallery wall for browser acceptance.",
    description: "A small Showcase Wall fixture for desktop and mobile testing.",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#b54b3a" },
    archetype: "gallery_showcase",
    recipe: "showcase_wall",
    variant: "artist_portfolio",
    recipeStarter: "starter_portfolio_wall",
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: SHOWCASE_VERSE_ID });
  if (!compiled.valid) throw new Error(`Showcase fixture compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`Showcase fixture validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

const SHOWCASE_PAYLOAD = compileShowcaseFixture();

function art(bg: string, fg: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><circle cx="400" cy="420" r="180" fill="${fg}"/><text x="400" y="900" text-anchor="middle" fill="#fff" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function showcaseMeta(over: Record<string, unknown>) {
  return {
    kind: "work",
    title: "", statement: "", medium: "", year: "", series: "", credits: "",
    featured: false, displayOrder: null, publishedAt: "2026-06-29T04:00:00.000Z",
    resourceIds: [], coverResourceId: null, client: "", location: "", dimensions: "", processNote: "",
    ...over,
  };
}

// 3 works. Top-level `showcase` is the Phase 1 projection the adapter prefers;
// metadata.showcase is the raw fallback; media carries the image.
const WORKS = [
  {
    id: 7301, visibility: "public", created_at: "2026-06-29T04:00:00.000Z",
    media: [{ url: art("#23323a", "#b54b3a", "I"), kind: "image" }],
    author: { displayName: "Visual User", username: "visual_user", pfp: "" },
    showcase: showcaseMeta({
      title: "Tidewrack No. 3", statement: "A study of salt and erosion.",
      medium: "Oil on linen", year: "2024", series: "Tidewrack", credits: "Studio Vey", featured: true,
    }),
    metadata: { showcase: showcaseMeta({ title: "Tidewrack No. 3", series: "Tidewrack", featured: true }) },
  },
  {
    id: 7302, visibility: "public", created_at: "2026-06-28T04:00:00.000Z",
    media: [{ url: art("#2a2433", "#c98a3a", "II"), kind: "image" }],
    author: { displayName: "Visual User", username: "visual_user", pfp: "" },
    showcase: showcaseMeta({ title: "Tidewrack No. 4", statement: "Companion piece.", medium: "Oil on linen", year: "2024", series: "Tidewrack" }),
    metadata: { showcase: showcaseMeta({ title: "Tidewrack No. 4", series: "Tidewrack" }) },
  },
  {
    id: 7303, visibility: "private", created_at: "2026-06-27T04:00:00.000Z",
    media: [{ url: art("#1d1d22", "#5a5a66", "X"), kind: "image" }],
    author: { displayName: "Visual User", username: "visual_user", pfp: "" },
    showcase: showcaseMeta({ title: "Unreleased Draft", statement: "Not for release.", medium: "Ink", year: "2025" }),
    metadata: { showcase: showcaseMeta({ title: "Unreleased Draft" }) },
  },
];

const OWNER_RESOURCES = [
  { id: "res-statement", resource_type: "text", title: "Wall Statement", description: "Exhibition statement.", url: null, visibility: "owner_only", metadata: { body: "Statement body." } },
  { id: "res-press", resource_type: "link", title: "Press Link", description: "A public press link.", url: "https://example.com/press", visibility: "public", metadata: {} },
];

type Role = "owner" | "member" | "visitor";

async function mockShowcaseApi(page: Page, role: Role) {
  const subAccId = role === "owner" ? 9601 : 9602;
  const works = role === "owner" ? WORKS : WORKS.filter((w) => w.visibility === "public");
  const resources = role === "owner" ? OWNER_RESOURCES : OWNER_RESOURCES.filter((r) => r.visibility === "public");

  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: SHOWCASE_VERSE_ID }) }),
  );

  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        verse: {
          ...SHOWCASE_PAYLOAD, id: SHOWCASE_VERSE_ID, verse_id: SHOWCASE_VERSE_ID, slug: SHOWCASE_SLUG,
          owner_user_id: 1001, member_count: 2, rooms: [], members: [],
        },
        manifest: SHOWCASE_PAYLOAD.manifest,
        subAcc: role === "visitor" ? null : {
          id: subAccId, versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "showcase_guest",
          membership: { role },
          profiledata: { username: role === "owner" ? "visual_user" : "showcase_guest", name: role === "owner" ? "Visual User" : "Showcase Guest" },
        },
      }),
    }),
  );

  await page.route(`**/verses/${SHOWCASE_VERSE_ID}/recipeState`, (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) }),
  );

  await page.route("**/verses/feed/item**", (route: Route) => {
    const id = new URL(route.request().url()).searchParams.get("postId");
    const post = works.find((w) => String(w.id) === String(id)) || works[0];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post }) });
  });

  await page.route("**/verses/feed**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: works, nextCursor: null }) }),
  );

  await page.route("**/verses/**/resources**", (route: Route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/access")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { url: "https://example.com/press" } }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: role === "owner" } }) });
  });
}

async function openShowcase(page: Page, viewport: { width: number; height: number }, role: Role, query = "") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockShowcaseApi(page, role);
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed${query}`);
  await waitForAppReady(page, ".sw");
}

async function expectNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(metrics.scroll).toBeLessThanOrEqual(metrics.client + 1);
}

test.describe("Showcase Wall Phase 5 browser acceptance", () => {
  test("owner desktop: the wall renders as a gallery and the composer/work view work", async ({ page }) => {
    await openShowcase(page, { width: 1440, height: 900 }, "owner");

    // ── The .sw gallery surface and its anatomy render ──
    await expect(page.locator(".sw").first()).toBeVisible();
    await expect(page.locator(".sw-spine")).toBeVisible();
    await expect(page.locator('[data-role="masthead"]').first()).toContainText("Showcase Browser Proof");
    await expect(page.locator(".sw-picrail")).toBeVisible();
    await expect(page.locator('[data-role="showcase-setup"]')).toBeVisible();
    await expect(page.locator('[data-role="featured"]')).toBeVisible();
    await expect(page.locator(".sw-feat")).toBeVisible();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    await expect(page.locator(".sw-frame.hung").first()).toBeVisible();
    await expect(page.locator('[data-role="artist-strip"]').first()).toBeVisible();
    await expect(page.locator('[data-role="caption-bar"]')).toBeVisible();
    await expect(page.locator(".sw-btn.primary", { hasText: "New work" }).first()).toBeVisible();
    await page.screenshot({ path: "test-results/showcase-phase5/desktop-wall.png" });

    // The stylesheet visibly applies: .sw is pinned full-bleed (≈ viewport height).
    const swBox = await page.locator(".sw").first().boundingBox();
    expect(swBox && swBox.height).toBeGreaterThan(600);

    // A framed work card opens the Showcase Work View (not generic post focus).
    await page.locator(".sw-frame.hung", { hasText: "Tidewrack No. 4" }).click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator('[data-role="showcase-workview"] h1')).toContainText("Tidewrack No. 4");
    await expect(page.locator(".sw-work .stmt")).toContainText("Companion piece");
    await page.locator(".sw-wv-back").click();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();

    // The Composer opens and gates create on title + image.
    await page.locator(".sw-btn.primary", { hasText: "New work" }).first().click();
    await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
    const publish = page.locator(".sw-btn.primary", { hasText: "Publish work" });
    await expect(publish).toBeDisabled();
    await page.locator(".sw-cinput.title").fill("Browser acceptance work");
    // Title alone is not enough on create — an image is still required.
    await expect(publish).toBeDisabled();

    await expectNoHorizontalOverflow(page);
  });

  test("owner desktop: focusPostId opens the Work View directly", async ({ page }) => {
    await openShowcase(page, { width: 1280, height: 860 }, "owner", "?focusPostId=7301");
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator('[data-role="showcase-workview"] h1')).toContainText("Tidewrack No. 3");
    await page.screenshot({ path: "test-results/showcase-phase5/desktop-workview.png" });
    await expectNoHorizontalOverflow(page);
  });

  test("member phone: bottom tabs show, caption + owner controls hidden, private work absent", async ({ page }) => {
    await openShowcase(page, { width: 390, height: 844 }, "member");
    await page.screenshot({ path: "test-results/showcase-phase5/phone-wall.png" });

    await expect(page.locator(".sw").first()).toBeVisible();
    await expect(page.locator(".sw-tabbar")).toBeVisible();
    await expect(page.locator(".sw-spine")).toBeHidden();
    await expect(page.locator('[data-role="caption-bar"]')).toBeHidden();
    await expect(page.locator(".sw-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);

    // Private work must not leak to a member.
    await expect(page.locator('[data-role="wall-grid"]')).not.toContainText("Unreleased Draft");
    await expect(page.locator(".sw-frame.hung", { hasText: "Tidewrack No. 3" }).first()).toBeVisible();

    await page.locator(".sw-frame.hung", { hasText: "Tidewrack No. 3" }).first().click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("anonymous visitor: public works visible, private hidden, no owner controls", async ({ page }) => {
    await openShowcase(page, { width: 1280, height: 820 }, "visitor");

    await expect(page.locator('[data-role="masthead"]').first()).toContainText("Showcase Browser Proof");
    await expect(page.locator(".sw-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
    await expect(page.locator('[data-role="wall-grid"]')).toContainText("Tidewrack No. 3");
    await expect(page.locator('[data-role="wall-grid"]')).not.toContainText("Unreleased Draft");
    await expectNoHorizontalOverflow(page);
  });
});
