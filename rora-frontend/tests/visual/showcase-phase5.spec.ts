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

// One work in the canonical runtime projection shape. The image arrives as an
// explicit descriptor — the surface never derives a URL from post media.
function runtimeWork(work: (typeof WORKS)[number]) {
  return {
    id: String(work.id),
    showcase: work.showcase,
    visibility: work.visibility,
    image: { kind: "legacy_public", src: work.media[0].url, width: null, height: null, mimeType: null },
    caption: "",
    createdAt: work.created_at,
    updatedAt: "2026-08-08T01:00:00.123456Z",
    artist: { displayName: "Visual User", avatar: null, subaccountId: "9601" },
  };
}

function showcaseRuntime(role: Role, works: typeof WORKS) {
  const isOwner = role === "owner";
  const seriesCounts = new Map<string, number>();
  for (const work of works) {
    const label = String(work.showcase.series || "");
    if (label) seriesCounts.set(label, (seriesCounts.get(label) || 0) + 1);
  }
  return {
    verseId: SHOWCASE_VERSE_ID,
    recipeInstanceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    identity: {
      verseTitle: "Showcase Browser Proof",
      title: "Showcase Browser Proof",
      statement: "A gallery wall for browser acceptance.",
      recipeLabel: "Showcase Wall",
      surfaceLabel: "The Wall",
      materialsLabel: "Press Kit",
      artist: { subaccountId: "9601", displayName: "Visual User", avatar: null, bio: null, links: [] },
    },
    summary: {
      countKind: "exact",
      workCount: works.length,
      featuredWorkId: String(works.find((w) => w.showcase.featured)?.id ?? ""),
      featuredOverflow: 0,
      series: [...seriesCounts.entries()].map(([series, count]) => ({ series, count })),
    },
    capabilities: {
      canPublishWorks: isOwner, canEditWorks: isOwner, canFeatureWorks: isOwner,
      canEditWallIdentity: isOwner, canManageMaterials: isOwner, canCompleteSetup: isOwner, canShare: true,
    },
    viewer: { scope: isOwner ? "owner" : "member", subaccountId: isOwner ? "9601" : "9602" },
    share: { slug: SHOWCASE_SLUG, wallPath: `/showcase/${SHOWCASE_SLUG}`, publiclyReadable: true },
    setup: isOwner
      ? [
          { key: "add-wall-statement", label: "Add a wall statement", done: true },
          { key: "publish-first-work", label: "Publish your first work", done: true },
          { key: "add-work-details", label: "Add work details", done: true },
          { key: "feature-first-work", label: "Feature one work", done: true },
          { key: "add-first-material", label: "Add a material", done: true },
          { key: "create-first-series", label: "Create a series", done: true },
          { key: "share-showcase", label: "Share the wall", done: false },
        ]
      : [],
  };
}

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

  // CONTRACT TRANSITION (Showcase logical closure): the wall used to read the
  // personalized social feed and infer owner controls from a Resource-manager
  // boolean. It now consumes the canonical Showcase runtime boundary, and every
  // management affordance comes from server-issued `capabilities`. The fixture
  // therefore serves that contract — the assertions below are unchanged.
  await page.route("**/verses/**/showcase/**", (route: Route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

    if (url.pathname.endsWith("/showcase/runtime")) {
      return json({ ok: true, runtime: showcaseRuntime(role, works) });
    }
    if (url.pathname.endsWith("/showcase/share")) {
      return json({ ok: true, target: "wall", path: `/showcase/${SHOWCASE_SLUG}`, publiclyReadable: true });
    }
    const workMatch = url.pathname.match(/\/showcase\/works\/(\d+)$/);
    if (workMatch) {
      const found = works.find((w) => String(w.id) === workMatch[1]);
      if (!found) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false, code: "SHOWCASE_WORK_NOT_FOUND" }) });
      return json({ ok: true, work: runtimeWork(found) });
    }
    if (url.pathname.endsWith("/showcase/works")) {
      const series = url.searchParams.get("series");
      const page = series ? works.filter((w) => w.showcase.series === series) : works;
      return json({ ok: true, works: page.map(runtimeWork), nextCursor: null, meta: { loaded: page.length, pageSize: 24, series } });
    }
    return json({ ok: true });
  });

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
    // Round 4 removed the picture rail: the owner found the top divider and its
    // works-count metadata noisy. The masthead below is the surviving identity.
    await expect(page.locator(".sw-picrail")).toHaveCount(0);
    await expect(page.locator('[data-role="showcase-setup"]')).toBeVisible();
    await expect(page.locator('[data-role="featured"]')).toBeVisible();
    await expect(page.locator(".sw-feat")).toBeVisible();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    await expect(page.locator(".sw-frame.hung").first()).toBeVisible();
    // Owner Polish R1: the duplicate Materials & Artist summary no longer sits at
    // the bottom of the Wall — the canonical artist identity is in the rail, and
    // the full artist strip lives on its own About destination.
    await expect(page.locator('[data-role="artist-strip"]')).toHaveCount(0);
    // Round 2 folded the rail's standalone artist strip into the About card.
    await expect(page.locator('.sw-snav [data-nav-key="about"] .av')).toBeVisible();
    await page.locator('.sw-snav [data-nav-key="about"]').click();
    await expect(page.locator('[data-role="artist-strip"]').first()).toBeVisible();
    await page.locator('.sw-snav [data-nav-key="wall"]').click();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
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
    // Opening a work is real in-Verse history: the coordinate is in the URL, and
    // browser Back returns to the wall instead of being eaten by the Verse
    // exit-seal (the recipe stamps its own history entries).
    expect(new URL(page.url()).searchParams.get("work")).toBe("7302");
    await page.goBack();
    await expect(page.locator('[data-role="wall-grid"]')).toBeVisible();
    expect(new URL(page.url()).searchParams.get("work")).toBeNull();

    await page.locator(".sw-frame.hung", { hasText: "Tidewrack No. 4" }).click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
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

  test("owner desktop: a legacy focusPostId link opens the Work View and is canonicalized", async ({ page }) => {
    await openShowcase(page, { width: 1280, height: 860 }, "owner", "?focusPostId=7301");
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    await expect(page.locator('[data-role="showcase-workview"] h1')).toContainText("Tidewrack No. 3");
    // The transient coordinate is retired in favour of the durable one, so the
    // work survives a reload and Back returns to the wall instead of the seal.
    const url = new URL(page.url());
    expect(url.searchParams.get("focusPostId")).toBeNull();
    expect(url.searchParams.get("work")).toBe("7301");
    await page.reload();
    await page.waitForSelector('[data-role="showcase-workview"]', { state: "visible" });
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

  // NOTE ON NAMING: this case used to be called "anonymous visitor" while it in
  // fact ran through `mockAuthenticatedApi` with a fabricated null subaccount —
  // one of the audit mismatches the recon called out. It is a non-owner VIEWER
  // case, and it is named that now. The genuinely anonymous path is the separate
  // public-wall test below, which mounts the unauthenticated route.
  test("non-owner viewer: public works visible, private hidden, no owner controls", async ({ page }) => {
    await openShowcase(page, { width: 1280, height: 820 }, "visitor");

    await expect(page.locator('[data-role="masthead"]').first()).toContainText("Showcase Browser Proof");
    await expect(page.locator(".sw-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
    await expect(page.locator('[data-role="wall-grid"]')).toContainText("Tidewrack No. 3");
    await expect(page.locator('[data-role="wall-grid"]')).not.toContainText("Unreleased Draft");
    await expectNoHorizontalOverflow(page);
  });

  test("anonymous public wall: readable with no session, read-only, private absent", async ({ page }) => {
    // Deliberately NO mockAuthenticatedApi: nothing about this journey may
    // require a session, a membership, or a manufactured Verse subaccount.
    const publicWorks = WORKS.filter((w) => w.visibility === "public");
    await page.route("**/verses/showcase/public/**", (route: Route) => {
      const url = new URL(route.request().url());
      const json = (body: unknown) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
      if (url.pathname.endsWith("/wall")) {
        const runtime = showcaseRuntime("visitor", publicWorks);
        return json({
          ok: true,
          verseSlug: SHOWCASE_SLUG,
          identity: runtime.identity,
          summary: runtime.summary,
          capabilities: {
            canPublishWorks: false, canEditWorks: false, canFeatureWorks: false,
            canEditWallIdentity: false, canManageMaterials: false, canCompleteSetup: false, canShare: true,
          },
          viewer: { scope: "public", subaccountId: null },
          works: publicWorks.map(runtimeWork),
          nextCursor: null,
          meta: { loaded: publicWorks.length, pageSize: 24, series: null },
        });
      }
      const workMatch = url.pathname.match(/\/works\/(\d+)$/);
      if (workMatch) {
        const found = publicWorks.find((w) => String(w.id) === workMatch[1]);
        if (!found) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false }) });
        return json({ ok: true, work: runtimeWork(found) });
      }
      return json({ ok: true });
    });

    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto(`/showcase/${SHOWCASE_SLUG}`);
    await page.waitForSelector(".sw", { state: "visible" });

    await expect(page.locator('[data-showcase-mode="public"]')).toBeVisible();
    await expect(page.locator('[data-role="masthead"]').first()).toContainText("Showcase Browser Proof");
    await expect(page.locator('[data-role="wall-grid"]')).toContainText("Tidewrack No. 3");
    // Members/Private work and every management affordance are absent.
    await expect(page.locator('[data-role="wall-grid"]')).not.toContainText("Unreleased Draft");
    await expect(page.locator(".sw-btn.primary", { hasText: "New work" })).toHaveCount(0);
    await expect(page.locator('[data-role="showcase-setup"]')).toHaveCount(0);
    // Materials are member-visibility Resources and have no public shelf.
    await expect(page.locator('[data-nav-key="materials"]')).toHaveCount(0);

    // A public work opens, and the URL keeps the coordinate so a reload resolves
    // the same target.
    await page.locator(".sw-frame.hung", { hasText: "Tidewrack No. 3" }).first().click();
    await expect(page.locator('[data-role="showcase-workview"]')).toBeVisible();
    expect(new URL(page.url()).searchParams.get("work")).toBe("7301");
    await page.reload();
    await page.waitForSelector('[data-role="showcase-workview"]', { state: "visible" });
    await expect(page.locator('[data-role="showcase-workview"] h1')).toContainText("Tidewrack No. 3");

    await expectNoHorizontalOverflow(page);
  });
});
