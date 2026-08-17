// SHOWCASE WALL — Owner Polish Round 1 browser fixture.
//
// A mocked-network harness for the REAL ShowcaseWallBlock mounted against a REAL
// compiled `gallery_showcase.showcase_wall` manifest. Derived from the Phase 6
// fixture (showcase-phase6.spec.ts) and extended with the states the polish
// evidence matrix requires: four+ works, a long Story, an absent Story, portrait
// / landscape / unavailable media, and an owner wall whose onboarding is either
// still open or fully complete.
//
// Nothing here fakes authority: `capabilities`, `summary.featuredWorkId` and the
// image descriptors are served in exactly the canonical runtime shapes, so a
// surface that derived its own permissions would still be caught.

import { expect, Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

export const SHOWCASE_VERSE_ID = 990_701;
export const SHOWCASE_SLUG = "showcase-owner-polish-r1";

function compileShowcaseFixture() {
  const config = {
    name: "Atelier North",
    slug: SHOWCASE_SLUG,
    tagline: "Paintings and works on paper from a coastal studio.",
    description: "A Showcase Wall fixture for the owner polish round.",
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

export const SHOWCASE_PAYLOAD = compileShowcaseFixture();

// Deterministic art served over HTTP from a same-origin path.
//
// It is NOT a data: URI on purpose — `showcaseImage.safeSource` accepts only an
// absolute-path or http(s) source, so a data: URI would silently render the
// tombstone and every crop/scrim/focal screenshot would be evidence of nothing.
// `w`/`h` become the descriptor's intrinsic size, so portrait/landscape focal
// behaviour is exercised from real image data.
const ART: Record<string, { bg: string; fg: string; label: string; w: number; h: number }> = {};

function art(bg: string, fg: string, label: string, w: number, h: number) {
  const key = `${label}-${w}x${h}`;
  ART[key] = { bg, fg, label, w, h };
  return `/fixture-art/${key}.svg`;
}

function artSvg(spec: { bg: string; fg: string; label: string; w: number; h: number }) {
  const { bg, fg, label, w, h } = spec;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0" stop-color="#f4efe6"/><stop offset="1" stop-color="${bg}"/></linearGradient></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#g)"/>`
    + `<circle cx="${w / 2}" cy="${h * 0.36}" r="${Math.min(w, h) * 0.24}" fill="${fg}"/>`
    + `<text x="${w / 2}" y="${h * 0.9}" text-anchor="middle" fill="#12121a" font-size="${Math.round(Math.min(w, h) / 8)}" font-family="Georgia,serif">${label}</text>`
    + `</svg>`;
}

async function mockFixtureArt(page: Page) {
  await page.route("**/fixture-art/**", (route: Route) => {
    const key = decodeURIComponent(new URL(route.request().url()).pathname.split("/").pop() || "").replace(/\.svg$/, "");
    const spec = ART[key];
    if (!spec) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: "image/svg+xml", body: artSvg(spec) });
  });
}

function showcaseMeta(over: Record<string, unknown>) {
  return {
    kind: "work",
    title: "", statement: "", medium: "", year: "", series: "", credits: "",
    featured: false, displayOrder: null, publishedAt: "2026-08-01T04:00:00.000Z",
    resourceIds: [], coverResourceId: null, client: "", location: "", dimensions: "", processNote: "",
    ...over,
  };
}

export const LONG_TITLE =
  "An Extremely Long Work Title That Keeps Going To Prove The Record Card And Caption Bar Wrap Or Truncate Gracefully Without Breaking Layout";
export const LONG_STORY =
  "This work began as a set of tidal rubbings taken on the north jetty over three winters. " +
  "The surface was built up in thin glazes and then scraped back until only the salt line remained, " +
  "which is the part of the story the picture keeps and the notebooks do not. " +
  "It was finished in a borrowed studio during a week of storms, and the last mark was made with the " +
  "flat of a palette knife because the brushes had all been packed. ".repeat(3);

export interface FixtureWork {
  id: number;
  visibility: string;
  created_at: string;
  image: { kind: string; src?: string; width: number | null; height: number | null; reason?: string };
  showcase: Record<string, unknown>;
}

// The canonical wall: featured landscape hero, a long-Story work, a no-Story
// work, an unavailable-media work, a members work and a private work.
export const WORKS: FixtureWork[] = [
  {
    id: 8101, visibility: "public", created_at: "2026-08-01T04:00:00.000Z",
    image: { kind: "legacy_public", src: art("#23323a", "#b54b3a", "I", 1600, 900), width: 1600, height: 900 },
    showcase: showcaseMeta({
      title: "Tidewrack No. 3",
      statement: "A study of salt and erosion along the north jetty, made across three winters.",
      medium: "Oil on linen", year: "2024", series: "Tidewrack", credits: "Studio Vey",
      featured: true, resourceIds: ["res-press"],
    }),
  },
  {
    id: 8102, visibility: "public", created_at: "2026-07-28T04:00:00.000Z",
    image: { kind: "legacy_public", src: art("#2a2433", "#c98a3a", "II", 900, 1400), width: 900, height: 1400 },
    showcase: showcaseMeta({
      title: LONG_TITLE, statement: LONG_STORY,
      medium: "Mixed media on panel", year: "2025", series: "Long Horizons",
      credits: "Studio Vey, with printing by North Atelier and framing by Coastline Editions",
      client: "A commissioning body with a very long institutional name indeed",
      location: "Shown at the North Atelier project space, second floor east gallery",
      dimensions: "220 × 180 cm (framed)", processNote: "A long process note. ".repeat(12),
    }),
  },
  {
    // No statement at all — the "absent Story" card must compose without noise.
    id: 8103, visibility: "public", created_at: "2026-07-24T04:00:00.000Z",
    image: { kind: "legacy_public", src: art("#1e2a24", "#7bb089", "III", 1200, 1200), width: 1200, height: 1200 },
    showcase: showcaseMeta({ title: "Untitled (Green Field)", medium: "Gouache", year: "2025" }),
  },
  {
    // Media the viewer may not have — the tombstone must never collapse the card.
    id: 8104, visibility: "public", created_at: "2026-07-20T04:00:00.000Z",
    image: { kind: "unavailable", reason: "legacy_protected", width: null, height: null },
    showcase: showcaseMeta({
      title: "Winter Ledger",
      statement: "A page from the studio ledger, kept every winter since 2019.",
      medium: "Ink on paper", year: "2023", series: "Tidewrack",
    }),
  },
  {
    id: 8105, visibility: "followers", created_at: "2026-07-16T04:00:00.000Z",
    image: { kind: "legacy_public", src: art("#2b2733", "#8aa4c8", "IV", 1400, 1000), width: 1400, height: 1000 },
    showcase: showcaseMeta({ title: "Members Preview", statement: "Shown to members first.", medium: "Gouache", year: "2025" }),
  },
  {
    id: 8106, visibility: "private", created_at: "2026-07-12T04:00:00.000Z",
    image: { kind: "legacy_public", src: art("#1d1d22", "#5a5a66", "X", 1000, 1250), width: 1000, height: 1250 },
    showcase: showcaseMeta({ title: "Unreleased Draft", statement: "Not for release.", medium: "Ink", year: "2025" }),
  },
];

// A portrait Featured hero — proves the hero crops without distortion when the
// lead work is taller than it is wide.
export const PORTRAIT_FEATURED: FixtureWork[] = WORKS.map((work, index) =>
  index === 0
    ? {
        ...work,
        image: { kind: "legacy_public", src: art("#2f2430", "#d08a55", "P", 900, 1500), width: 900, height: 1500 },
        showcase: { ...work.showcase, title: "Standing Figure (Portrait Lead)" },
      }
    : work,
);

// A Featured work whose media is gone — the hero must stay composed.
export const UNAVAILABLE_FEATURED: FixtureWork[] = WORKS.map((work, index) =>
  index === 0
    ? { ...work, image: { kind: "unavailable", reason: "legacy_protected", width: null, height: null } }
    : work,
);

export const OWNER_RESOURCES = [
  { id: "res-statement", resource_type: "text", title: "Wall Statement", description: "Exhibition statement.", url: null, visibility: "owner_only", metadata: { body: "Statement body for the wall." } },
  { id: "res-press", resource_type: "link", title: "Press Link", description: "A public press link.", url: "https://example.com/press", visibility: "public", metadata: {} },
  { id: "res-kit", resource_type: "pdf", title: "Press Kit", description: "Images, captions and a short biography.", url: null, visibility: "public", metadata: {} },
  { id: "res-cred", resource_type: "file", title: "Credits.txt", description: "Full credit list.", url: null, visibility: "followers", metadata: {} },
];

export type Role = "owner" | "member" | "visitor";

export interface DiscussionSeed {
  id: string; parentId: string | null; text: string; createdAt: string;
  author: { subaccountId: string; displayName: string; avatar: null; isOwner: boolean } | null;
}

export interface MockOpts {
  role: Role;
  /** Canonical recipeState structural layout; undefined models a pre-layout Verse. */
  layoutKey?: string | null;
  /** seeded comments for work 8102, keyed thread-first */
  discussion?: DiscussionSeed[];
  discussionFails?: boolean;
  works?: FixtureWork[];
  resources?: typeof OWNER_RESOURCES;
  /** false → every setup task done, so the onboarding strip is not rendered. */
  onboarding?: boolean;
  statement?: string;
}

function runtimeWork(work: FixtureWork) {
  return {
    id: String(work.id),
    showcase: work.showcase,
    visibility: work.visibility,
    image: work.image,
    caption: "",
    createdAt: work.created_at,
    updatedAt: "2026-08-09T01:00:00.123456Z",
    viewCount: 17,
    artist: { displayName: "Mara Vale", avatar: null, subaccountId: "9601" },
  };
}

function showcaseRuntime(opts: MockOpts, works: FixtureWork[]) {
  const isOwner = opts.role === "owner";
  const seriesCounts = new Map<string, number>();
  for (const work of works) {
    const label = String(work.showcase.series || "");
    if (label) seriesCounts.set(label, (seriesCounts.get(label) || 0) + 1);
  }
  const featured = works.find((w) => w.showcase.featured === true) || null;
  const setupDone = opts.onboarding === false;
  return {
    verseId: SHOWCASE_VERSE_ID,
    recipeInstanceId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    ...(opts.layoutKey === undefined ? {} : { layoutKey: opts.layoutKey }),
    identity: {
      verseTitle: "Atelier North",
      title: "Atelier North",
      statement: opts.statement ?? "Paintings and works on paper from a coastal studio.",
      recipeLabel: "Showcase Wall",
      surfaceLabel: "The Wall",
      materialsLabel: "Studio Materials",
      artist: {
        subaccountId: "9601", displayName: "Mara Vale", avatar: null,
        bio: "Painter working between the studio and the shoreline.", links: [],
      },
    },
    summary: {
      countKind: "exact",
      workCount: works.length,
      featuredWorkId: featured ? String(featured.id) : null,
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
          { key: "add-wall-statement", label: "Add a wall statement", done: setupDone },
          { key: "publish-first-work", label: "Publish your first work", done: true },
          { key: "add-work-details", label: "Add work details", done: true },
          { key: "feature-first-work", label: "Feature one work", done: true },
          { key: "add-first-material", label: "Add a material", done: setupDone },
          { key: "create-first-series", label: "Create a series", done: setupDone },
          { key: "share-showcase", label: "Share the wall", done: setupDone },
        ]
      : [],
  };
}

/** Every API call the wall makes, recorded so the request ledger is real. */
export interface RequestLog { urls: string[] }

export async function mockShowcaseApi(page: Page, opts: MockOpts, log?: RequestLog) {
  const subAccId = opts.role === "owner" ? 9601 : 9602;
  const baseWorks = opts.works ?? WORKS;
  const works = opts.role === "owner"
    ? baseWorks
    : baseWorks.filter((w) => w.visibility === "public" || (opts.role === "member" && w.visibility === "followers"));
  const baseResources = opts.resources ?? OWNER_RESOURCES;
  const resources = opts.role === "owner"
    ? baseResources
    : baseResources.filter((r) => r.visibility === "public" || (opts.role === "member" && r.visibility === "followers"));

  // ONE branching handler for every /verses/* call. A second broad route would
  // shadow the specifics (last-registered wins), and `**/verses/**` also matches
  // Vite's own `/src/verses/*.js` module scripts — those MUST fall through or
  // the app never boots.
  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();
    if (!p.startsWith("/verses/")) return route.continue();
    if (log) log.urls.push(`${method} ${p}${url.search}`);

    if (p.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: SHOWCASE_VERSE_ID }) });
    }
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          verse: {
            ...SHOWCASE_PAYLOAD, id: SHOWCASE_VERSE_ID, verse_id: SHOWCASE_VERSE_ID, slug: SHOWCASE_SLUG,
            name: "Atelier North", owner_user_id: 1001, member_count: 3, rooms: [], members: [],
            template_key: "aesthetic_club", builder_config: {}, manifest: SHOWCASE_PAYLOAD.manifest, routes: SHOWCASE_PAYLOAD.routes,
          },
          manifest: SHOWCASE_PAYLOAD.manifest, verseType: "aesthetic_club",
          subAcc: opts.role === "visitor" ? null : {
            id: subAccId, user_id: opts.role === "owner" ? 1001 : 1002, verse_id: SHOWCASE_VERSE_ID, versetype: "self_verse",
            username: opts.role === "owner" ? "mara_vale" : "showcase_guest",
            membership: { role: opts.role, status: "active" },
            profiledata: {
              username: opts.role === "owner" ? "mara_vale" : "showcase_guest",
              name: opts.role === "owner" ? "Mara Vale" : "Showcase Guest",
              displayName: opts.role === "owner" ? "Mara Vale" : "Showcase Guest",
            },
          },
        }),
      });
    }
    if (p === `/verses/${SHOWCASE_VERSE_ID}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: {
        setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [],
        ...(opts.layoutKey === undefined ? {} : { layoutKey: opts.layoutKey }),
      } }) });
    }
    if (p === `/verses/${SHOWCASE_VERSE_ID}/members`) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          owner_user_id: 1001,
          members: [
            { id: 1001, subaccount_id: 9601, role: "owner", display_name: "Mara Vale", username: "mara_vale", joined_at: "2025-12-01T00:00:00Z" },
            { id: 1002, subaccount_id: 9602, role: "member", display_name: "Ada Member", username: "ada", joined_at: "2026-01-02T00:00:00Z" },
          ],
        }),
      });
    }
    if (p.includes("/showcase/runtime")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, runtime: showcaseRuntime(opts, works) }) });
    }
    // ── Work views ──
    const viewMatch = p.match(/\/showcase\/works\/(\d+)\/view$/);
    if (viewMatch) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, workId: viewMatch[1], counted: true, viewCount: 42 }),
      });
    }

    // ── Work discussion ──
    const discussionMatch = p.match(/\/showcase\/works\/(\d+)\/discussion$/);
    if (discussionMatch) {
      if (opts.discussionFails) {
        return route.fulfill({
          status: 500, contentType: "application/json",
          body: JSON.stringify({ ok: false, error: "Discussion could not be loaded." }),
        });
      }
      const seeded = opts.discussion ?? [];
      if (method === "POST") {
        const body = JSON.parse(route.request().postData() || "{}");
        return route.fulfill({
          status: 201, contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            comment: {
              id: "9999", parentId: body.parentId ?? null, text: String(body.text || ""),
              createdAt: "2026-08-10T10:00:00.000Z",
              author: { subaccountId: "9601", displayName: "Mara Vale", avatar: null, isOwner: true },
            },
          }),
        });
      }
      const roots = seeded.filter((c) => !c.parentId);
      const threads = roots.map((root) => ({
        ...root, replies: seeded.filter((c) => c.parentId === root.id),
      }));
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          ok: true, workId: discussionMatch[1], threads, total: seeded.length,
          nextCursor: null, capabilities: { canComment: true, canReply: true },
        }),
      });
    }
    if (p.includes("/showcase/share")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, target: "wall", path: `/showcase/${SHOWCASE_SLUG}`, publiclyReadable: true }) });
    }
    const workMatch = p.match(/\/showcase\/works\/(\d+)$/);
    if (workMatch) {
      const found = works.find((w) => String(w.id) === workMatch[1]);
      if (!found) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false, code: "SHOWCASE_WORK_NOT_FOUND" }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, work: runtimeWork(found) }) });
    }
    if (p.includes("/showcase/works")) {
      const series = url.searchParams.get("series");
      const shown = series ? works.filter((w) => w.showcase.series === series) : works;
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, works: shown.map(runtimeWork), nextCursor: null, meta: { loaded: shown.length, pageSize: 24, series } }),
      });
    }
    if (p.includes("/resources")) {
      if (p.endsWith("/access")) {
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, access: { url: "https://example.com/press" } }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, resources, viewer: { viewerCanManage: opts.role === "owner" } }) });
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

export async function openShowcase(
  page: Page,
  viewport: { width: number; height: number },
  opts: MockOpts,
  query = "",
  log?: RequestLog,
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockFixtureArt(page);
  await mockShowcaseApi(page, opts, log);
  await page.goto(`/verse/${SHOWCASE_SLUG}/feed${query}`);
  await waitForAppReady(page, ".sw");
  // `.sw` mounts before the runtime projection lands, and every capability-driven
  // control (the action island, the record grid) appears only afterwards. Wait for
  // the resolved surface, or a measurement taken under load reads a wall that has
  // not finished arriving.
  if (query.includes("work=")) return;
  await page.locator("[data-showcase-layout-root]").waitFor({ state: "visible" });
  if (opts.layoutKey !== undefined && opts.layoutKey !== "showcase.layout.homeRail.v1") {
    if (["showcase.layout.promenade.v1", "showcase.layout.cabinet.v1"].includes(String(opts.layoutKey))
      && (opts.works ?? WORKS).length > 0) {
      // Readiness for the alternative roots: a Work plate on collection
      // destinations, a Series door/register row on the Series index, the empty
      // board, or — for Materials/Artist, which have none of those — the
      // destination heading every root renders. Waiting only for
      // `[data-work-id]` hangs on `?sw=series`, `?sw=materials` and `?sw=about`.
      await page.locator('[data-work-id], [data-series-key], [data-role="collection-empty"], [data-showcase-destination-heading]')
        .first().waitFor({ state: "visible" });
    }
    return;
  }
  // A deliberately empty collection has no plate to wait for; the capability
  // control is the readiness signal in every case.
  const expectsWorks = (opts.works ?? WORKS).length > 0;
  if (expectsWorks) await page.locator(".sw-frame").first().waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Share wall" }).first().waitFor({ state: "visible" });
}

// ── shared probes ──────────────────────────────────────────────────────────

export async function expectNoDocumentOverflow(page: Page) {
  const m = await page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  expect(m.scroll, "document should not overflow horizontally").toBeLessThanOrEqual(m.client + 1);
}

export async function findOverflowers(page: Page, rootSelector: string, tol = 2) {
  return page.evaluate(({ rootSelector, tol }) => {
    const root = document.querySelector(rootSelector);
    if (!root) return [] as { cls: string; right: number; left: number; w: number }[];
    const vw = window.innerWidth;
    const out: { cls: string; right: number; left: number; w: number }[] = [];
    // Content that sits inside a deliberately swipeable strip (the series chips)
    // is not "escaping" — its own scroller bounds it. Only unbounded escape is a
    // defect, so walk up and skip anything a horizontal scroller owns.
    const insideHorizontalScroller = (el: Element) => {
      let node: Element | null = el.parentElement;
      while (node && node !== root) {
        const ox = getComputedStyle(node).overflowX;
        if ((ox === "auto" || ox === "scroll") && node.scrollWidth > node.clientWidth + 1) return true;
        node = node.parentElement;
      }
      return false;
    };
    root.querySelectorAll("*").forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (insideHorizontalScroller(el)) return;
      if (r.right > vw + tol || r.left < -tol) {
        const cls = (el as HTMLElement).className;
        out.push({ cls: typeof cls === "string" ? cls.slice(0, 60) : "", right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width) });
      }
    });
    return out.slice(0, 12);
  }, { rootSelector, tol });
}

/** Rows of grid children keyed by rounded top edge → cards-per-row proof. */
export async function gridRowCounts(page: Page, itemSelector: string) {
  return page.evaluate((sel) => {
    const rows = new Map<number, number>();
    document.querySelectorAll(sel).forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const key = Math.round(r.top / 8) * 8;
      rows.set(key, (rows.get(key) || 0) + 1);
    });
    return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, count]) => count);
  }, itemSelector);
}

/** The geometry the polish brief asks to be measured. */
export async function measureWall(page: Page) {
  return page.evaluate(() => {
    const box = (sel: string) => {
      const el = document.querySelector(sel) as HTMLElement | null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        w: Math.round(r.width), h: Math.round(r.height),
        left: Math.round(r.left), right: Math.round(r.right),
        maxWidth: cs.maxWidth, padLeft: cs.paddingLeft, padRight: cs.paddingRight,
      };
    };
    // Round 4 replaced the wrapping grid with the 2×2 reel track.
    const grid = document.querySelector(".sw-reel .track, .sw-recgrid, .sw-grid") as HTMLElement | null;
    return {
      viewport: window.innerWidth,
      docScroll: document.documentElement.scrollWidth,
      rail: box(".sw-spine"),
      stage: box(".sw-stagecol"),
      pad: box(".sw-pad"),
      mast: box(".sw-mast"),
      mastH1: box(".sw-mast h1"),
      featured: box(".sw-feat"),
      grid: grid ? { w: Math.round(grid.getBoundingClientRect().width), cols: getComputedStyle(grid).gridTemplateColumns, gap: getComputedStyle(grid).gap } : null,
      card: box(".sw-frame"),
      cardArt: box(".sw-frame .pic, .sw-frame .sw-art"),
      railHeading: (() => {
        const el = document.querySelector(".sw-spine .rail-h") as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { text: el.textContent, fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0] };
      })(),
      navCardHeights: [...document.querySelectorAll(".sw-navcard")]
        .map((el) => Math.round((el as HTMLElement).getBoundingClientRect().height)),
      cardTitle: (() => {
        const el = document.querySelector(".sw-frame.plate .info .t, .sw-plaque .t") as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0] };
      })(),
      collectionHeading: (() => {
        // Round 2 gave Featured its own `.sw-collh` heading, so this probe must
        // name the WALL GRID's heading rather than the first one in the document.
        const el = document.querySelector('[data-role="wall-grid"] .sw-collh') as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { text: el.textContent, fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0] };
      })(),
      sectionHeading: (() => {
        const el = document.querySelector('[data-role="wall-grid"] h2') as HTMLElement | null;
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { text: el.textContent, fontSize: cs.fontSize, fontFamily: cs.fontFamily.split(",")[0] };
      })(),
      mastAlign: (() => {
        const el = document.querySelector(".sw-mast") as HTMLElement | null;
        return el ? getComputedStyle(el).textAlign : null;
      })(),
      counts: {
        cards: document.querySelectorAll(".sw-frame").length,
        // rendered, not merely present: a display:none control is neither in the
        // layout nor in the accessibility tree
        mastActions: [...document.querySelectorAll('[data-role="masthead"] button')]
          .filter((el) => (el as HTMLElement).getBoundingClientRect().width > 0).length,
        newWorkVisible: [...document.querySelectorAll("button")]
          .filter((el) => el.textContent?.trim().startsWith("New work") && (el as HTMLElement).getBoundingClientRect().width > 0).length,
        shareWallVisible: [...document.querySelectorAll("button")]
          .filter((el) => el.textContent?.trim().startsWith("Share wall") && (el as HTMLElement).getBoundingClientRect().width > 0).length,
        navCards: document.querySelectorAll(".sw-snav button").length,
        island: [...document.querySelectorAll('[data-role="rail-island"]')]
          .filter((el) => (el as HTMLElement).getBoundingClientRect().width > 0).length,
        materialsArtistBlock: document.querySelectorAll('[data-role="wall-materials-artist"]').length,
        railArtistStrip: document.querySelectorAll(".sw-spine .foot .who").length,
        iconPlates: [...document.querySelectorAll(".sw-navcard .ic")]
          .filter((el) => getComputedStyle(el).borderTopWidth !== "0px").length,
      },
    };
  });
}
