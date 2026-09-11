// Collection Atlas Phase 6 — Fresh-User UX Acceptance + Visual Polish.
//
// boards_collections.collection_atlas ("The Field Table"). Phase 5 already
// live-certified the backend/runtime data path (78/78, zero residue). Phase 6 is
// the fresh-user UX + visual polish + device-matrix pass. This spec mounts the
// REAL CollectionAtlasBlock runtime against a REAL compiled collection_atlas
// manifest for owner / member / visitor and proves, with screenshots + an
// automated horizontal-overflow / collapsed-control scan on every surface:
//   1. device matrix (desktop / laptop / tablet-land / tablet-port / phone-lg /
//      phone / phone-sm) renders the Field Table cleanly with no overflow,
//   2. empty / error owner + visitor states are intentional,
//   3. the composer is usable across the device matrix,
//   4. the source cabinet holds long rows across the device matrix,
//   5. the entry ledger holds long content,
//   6. a REAL in-panel Command Panel click-through (open launcher → run each
//      collection-atlas command → observe the atlas react),
//   7. owner/member/visitor privacy cleanliness (no private leak, no owner chrome).
//
// Network is MOCKED (mirrors showcase-phase6 + the self-verse command-launcher
// proof): one branching `/verses/**` handler decides everything, passing through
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
const SHOT_DIR = path.resolve(__dirname, "../../test-results/collection-atlas-phase6");

const ATLAS_VERSE_ID = 990_701;
const ATLAS_SLUG = "ca-phase6-browser";

function shot(name: string) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  return path.join(SHOT_DIR, name);
}

function compileAtlasFixture() {
  const config = {
    name: "Field Notes — North Coast",
    slug: ATLAS_SLUG,
    tagline: "A sourced atlas of coastal field references.",
    description: "Salt, erosion, and material references collected along the north shore.",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#2f7256" },
    archetype: "boards_collections",
    recipe: "collection_atlas",
    variant: "research_collection",
    recipeStarter: "research_collection",
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: ATLAS_VERSE_ID });
  if (!compiled.valid) throw new Error(`Atlas fixture compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`Atlas fixture validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

const ATLAS_PAYLOAD = compileAtlasFixture();

function art(bg: string, fg: string, label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="${bg}"/><circle cx="400" cy="420" r="180" fill="${fg}"/><text x="400" y="900" text-anchor="middle" fill="#fff" font-size="64" font-family="Arial">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function atlasMeta(over: Record<string, unknown>) {
  return {
    kind: "entry",
    title: "", note: "", sectionKey: "", sectionLabel: "",
    tags: [] as string[], sourceType: "note",
    sourceLabel: null as string | null, sourceUrl: null as string | null, credit: null as string | null,
    capturedAt: null as string | null, featured: false, pinned: false, sortIndex: null as number | null,
    resourceIds: [] as string[], coverResourceId: null as string | null,
    ...over,
  };
}

const LONG_TITLE = "An Extremely Long Field Entry Title That Keeps Going To Prove The Plate, Keystone And Ledger Wrap Or Truncate Gracefully Without Breaking The Field Table Layout";
const LONG_NOTE = "This is a deliberately long field note written to stress the index plate body clamp, the ledger note column, and the mobile layout. It should wrap and clamp cleanly. ".repeat(6);
const LONG_URL = "https://example.com/very/long/citation/path/that/should/wrap/or/truncate/without/pushing/the/ledger/record/wider/than/the/viewport?ref=north-coast-field-notes&section=materials";
const MANY_TAGS = ["rust", "salt", "erosion", "jetty", "tidewrack", "north", "coast", "material", "weathered", "iron", "concrete", "driftwood"];

// entry helper: sets BOTH the top-level projection (post.collectionAtlas) and the
// raw metadata mirror (post.metadata.collectionAtlas), exactly like the feed does.
function entry(id: number, visibility: string, over: Record<string, unknown>, media?: string) {
  const meta = atlasMeta(over);
  return {
    id, visibility, created_at: "2026-07-01T04:00:00.000Z",
    author: { displayName: "Wren Halloran", username: "wren", pfp: "" },
    ...(media ? { media: [{ url: media, kind: "image", isCover: true }] } : {}),
    collectionAtlas: meta,
    metadata: { collectionAtlas: meta },
  };
}

const ENTRIES = [
  // keystone (featured, image, has sources — one public + one owner-only → hidden count for visitor)
  entry(8801, "public", {
    title: "Tidewrack survey — jetty face", note: "Salt bloom and iron staining charted along the north jetty at low water.",
    sectionKey: "shoreline", sectionLabel: "Shoreline", tags: ["salt", "iron", "jetty"],
    sourceType: "image", sourceLabel: "Field capture", credit: "W. Halloran", featured: true,
    capturedAt: "2026-06-20", resourceIds: ["res-link", "res-note"],
  }, art("#23323a", "#5ba081", "I")),
  // note-only, pinned
  entry(8802, "public", {
    title: "Why erosion reads as a grammar", note: "A written plate — no image. Erosion patterns behave like a grammar of the material; this note keeps the thought filed under Shoreline.",
    sectionKey: "shoreline", sectionLabel: "Shoreline", tags: ["erosion"], pinned: true,
    sourceType: "note", credit: "field log",
  }),
  // reference (quote)
  entry(8803, "public", {
    title: "Weathering is a slow archive of weather.", note: "From a coastal geology field guide.",
    sectionKey: "materials", sectionLabel: "Materials", sourceType: "reference",
    sourceLabel: "Coastal Geology, 3rd ed.", sourceUrl: "https://example.com/coastal-geology", credit: "M. Okonkwo",
  }),
  // link
  entry(8804, "public", {
    title: "Rust chemistry primer", note: "External reference on oxide layers.",
    sectionKey: "materials", sectionLabel: "Materials", sourceType: "link",
    sourceLabel: "example.com", sourceUrl: "https://example.com/rust", tags: ["rust", "material"],
  }),
  // long-content stress
  entry(8805, "public", {
    title: LONG_TITLE, note: LONG_NOTE, sectionKey: "long-horizons", sectionLabel: "Long Horizons",
    tags: MANY_TAGS, sourceType: "link", sourceLabel: "A very long source label that should truncate inside the source stamp without breaking the plate",
    sourceUrl: LONG_URL, credit: "A very long credit line attributing many collaborators and patrons indeed",
    capturedAt: "2026-05-11",
  }),
  // member-only
  entry(8806, "followers", {
    title: "Members note — unpublished sketch", note: "For members.",
    sectionKey: "shoreline", sectionLabel: "Shoreline", sourceType: "note",
  }),
  // private
  entry(8807, "private", {
    title: "Private draft — not for release", note: "Owner only.",
    sectionKey: "materials", sectionLabel: "Materials", sourceType: "note",
  }),
  // file, no section (→ Uncategorized)
  entry(8808, "public", {
    title: "Scan — tide table 1974", note: "A file-backed reference.",
    sourceType: "file", sourceLabel: "tide-table-1974.pdf",
  }),
];

const RESOURCES = [
  { id: "res-note", resource_type: "text", title: "Wall statement (note)", description: "An owner-only note.", url: null, visibility: "owner_only", metadata: { body: "The atlas gathers salt, erosion and material references from the north shore. This is a text note opened safely in-app — never a signed URL." } },
  { id: "res-link", resource_type: "link", title: "Public reference link", description: "A public citation.", url: "https://example.com/reference", visibility: "public", metadata: {} },
  { id: "res-pdf", resource_type: "pdf", title: "A Very Long Source-Cabinet PDF Title That Must Truncate Or Wrap Without Blowing Out The Drawer Row Width On Any Device", description: "A long description that also needs to stay contained so the card-catalogue row never overflows horizontally on phone.", url: null, visibility: "public", metadata: {} },
  { id: "res-file", resource_type: "file", title: "Credits.txt", description: "Members file.", url: null, visibility: "followers", metadata: {} },
  { id: "res-img", resource_type: "image", title: "Reference plate scan", description: "Owner-only image.", url: null, visibility: "owner_only", metadata: {} },
  // starter-kit provenance → satisfies the import-starter-kit setup task
  { id: "res-starter", resource_type: "text", title: "Starter — how to file a section", description: "From the starter kit.", url: null, visibility: "owner_only", metadata: { body: "Starter material.", provenance: { source_pack_slug: "collection-atlas-starter-kit" } } },
];

type Role = "owner" | "member" | "visitor";
interface MockOpts { role: Role; entries?: typeof ENTRIES; resources?: typeof RESOURCES; feedError?: boolean; }

async function mockAtlasApi(page: Page, opts: MockOpts) {
  const { role, feedError } = opts;
  const subAccId = role === "owner" ? 9701 : 9702;
  const roleEntry = (e: (typeof ENTRIES)[number]) =>
    e.visibility === "public" || (role === "member" && e.visibility === "followers");
  const baseEntries = opts.entries ?? ENTRIES;
  const entries = role === "owner" ? baseEntries : baseEntries.filter(roleEntry);
  const baseResources = opts.resources ?? RESOURCES;
  const resources = role === "owner"
    ? baseResources
    : baseResources.filter((r) => r.visibility === "public" || (role === "member" && r.visibility === "followers"));

  await page.route("**/verses/**", (route: Route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    const method = route.request().method().toUpperCase();

    // Vite serves real module scripts under /src/verses/*; only intercept the API.
    if (!p.startsWith("/verses/")) return route.continue();

    if (p.includes("/verses/resolve/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: ATLAS_VERSE_ID }) });
    }
    if (p.includes("/verses/enter/")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          verse: {
            ...ATLAS_PAYLOAD, id: ATLAS_VERSE_ID, verse_id: ATLAS_VERSE_ID, slug: ATLAS_SLUG,
            name: "Field Notes — North Coast", owner_user_id: 1001, member_count: 3, rooms: [], members: [],
            template_key: "aesthetic_club", builder_config: {}, manifest: ATLAS_PAYLOAD.manifest, routes: ATLAS_PAYLOAD.routes,
          },
          manifest: ATLAS_PAYLOAD.manifest, verseType: "aesthetic_club",
          subAcc: role === "visitor" ? null : {
            id: subAccId, user_id: role === "owner" ? 1001 : 1002, verse_id: ATLAS_VERSE_ID, versetype: "self_verse",
            username: role === "owner" ? "wren" : "atlas_guest",
            membership: { role, status: "active" },
            profiledata: { username: role === "owner" ? "wren" : "atlas_guest", name: role === "owner" ? "Wren Halloran" : "Atlas Guest", displayName: role === "owner" ? "Wren Halloran" : "Atlas Guest" },
          },
        }),
      });
    }
    if (p === `/verses/${ATLAS_VERSE_ID}/recipeState`) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }) });
    }
    if (p === `/verses/${ATLAS_VERSE_ID}/members`) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          owner_user_id: 1001,
          members: [
            { id: 1001, subaccount_id: 9701, role: "owner", display_name: "Wren Halloran", username: "wren", joined_at: "2025-12-01T00:00:00Z" },
            { id: 1002, subaccount_id: 9702, role: "member", display_name: "Ada Member", username: "ada", joined_at: "2026-01-02T00:00:00Z" },
          ],
        }),
      });
    }
    if (p.includes("/verses/feed/item")) {
      const id = url.searchParams.get("postId");
      const post = entries.find((e) => String(e.id) === String(id)) || entries[0];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post }) });
    }
    if (p.includes("/verses/feed")) {
      if (feedError) {
        return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "The field table could not be opened right now." }) });
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: entries, nextCursor: null }) });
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

async function openAtlas(page: Page, viewport: { width: number; height: number }, opts: MockOpts, query = "") {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockAtlasApi(page, opts);
  await page.goto(`/verse/${ATLAS_SLUG}/board${query}`);
  await waitForAppReady(page, ".ca");
}

// ── measurement helpers ────────────────────────────────────────────────────

async function expectNoDocumentOverflow(page: Page) {
  const m = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  expect(m.scroll, "document should not overflow horizontally").toBeLessThanOrEqual(m.client + 1);
}

// Elements inside an intentional horizontal scroller (a scroll-snap rail such as
// the phone section band, pinned lane, or related rail) legitimately extend past
// the viewport — they are reachable by scrolling that rail, and the DOCUMENT does
// not widen (guarded separately by expectNoDocumentOverflow). Skip any element
// with a horizontally-scrollable ancestor so the probe flags only true layout
// overflow (content that pushes the page wider with nowhere to scroll).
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
    const out: { cls: string; right: number; left: number; w: number }[] = [];
    root.querySelectorAll("*").forEach((el) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + tol || r.left < -tol) {
        if (inHScroller(el)) return;
        const cls = (el as HTMLElement).className;
        out.push({ cls: typeof cls === "string" ? cls.slice(0, 60) : "", right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width) });
      }
    });
    return out.slice(0, 12);
  }, { rootSelector, tol });
}

// A visible button collapsed below `min` px wide is the width-less-button trap.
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

test.describe("Collection Atlas Phase 6 — device matrix + overflow scan", () => {
  for (const vp of MATRIX) {
    test(`owner atlas renders cleanly at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      await openAtlas(page, vp, { role: "owner" });

      await expect(page.locator(".ca").first()).toBeVisible();
      await expect(page.locator('[data-role="atlas-bar"]').first()).toContainText("Field Notes");
      await expect(page.locator(".ca-worktable").first()).toBeVisible();
      await expect(page.locator(".ca-plate").first()).toBeVisible();

      // right source drawer on ≥ tablet-landscape; bottom tab bar on phone.
      if (vp.width >= 600) {
        await expect(page.locator(".ca-drawer").first()).toBeVisible();
        await expect(page.locator(".ca-tabbar")).toBeHidden();
      } else {
        await expect(page.locator(".ca-tabbar")).toBeVisible();
        await expect(page.locator(".ca-legend")).toBeHidden();
      }

      await page.screenshot({ path: shot(`atlas-${vp.name}.png`) });

      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".ca");
      expect(overflowers, `no element should overflow the viewport at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);

      const collapsed = await collapsedControls(page, ".ca button");
      expect(collapsed, `no button should collapse at ${vp.name}: ${JSON.stringify(collapsed)}`).toEqual([]);
    });
  }
});

test.describe("Collection Atlas Phase 6 — empty / error states", () => {
  test("owner empty atlas is intentional + shows setup (first-use)", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "owner", entries: [], resources: [] });
    await expect(page.locator('[data-role="empty-atlas"]')).toBeVisible();
    await expect(page.locator('[data-role="empty-atlas"]')).toContainText("Start the atlas");
    await expect(page.locator('[data-role="empty-atlas"] .ca-btn.primary')).toBeVisible();
    await expect(page.locator('[data-role="atlas-setup"]')).toBeVisible();
    await page.screenshot({ path: shot("empty-owner-desktop.png") });
    await expectNoDocumentOverflow(page);
  });

  test("owner empty atlas on phone does not overlap the tab bar", async ({ page }) => {
    await openAtlas(page, { width: 390, height: 844 }, { role: "owner", entries: [], resources: [] });
    await expect(page.locator('[data-role="empty-atlas"]')).toBeVisible();
    await expect(page.locator(".ca-tabbar")).toBeVisible();
    await page.screenshot({ path: shot("empty-owner-phone.png") });
    // The phone tab bar is position:absolute over the internal scroller, and the
    // scroll pad carries a bottom padding that clears it. Scroll to the bottom and
    // assert the empty card still clears the tab bar (content is never covered).
    const clearsTabBar = await page.evaluate(() => {
      const tab = document.querySelector(".ca-tabbar") as HTMLElement | null;
      const scroll = document.querySelector(".ca-scroll") as HTMLElement | null;
      const empty = document.querySelector('[data-role="empty-atlas"]') as HTMLElement | null;
      if (!tab || !scroll || !empty) return false;
      scroll.scrollTop = scroll.scrollHeight;
      return empty.getBoundingClientRect().bottom <= tab.getBoundingClientRect().top + 1;
    });
    expect(clearsTabBar, "the empty card must clear the absolute tab bar after scrolling").toBeTruthy();
    await expectNoDocumentOverflow(page);
  });

  test("visitor empty atlas is safe (no owner setup / CTA)", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "visitor", entries: [], resources: [] });
    await expect(page.locator('[data-role="empty-atlas"]')).toBeVisible();
    await expect(page.locator('[data-role="empty-atlas"]')).toContainText("still being charted");
    await expect(page.locator('[data-role="atlas-setup"]')).toHaveCount(0);
    await expect(page.locator(".ca-btn.primary", { hasText: "Add first entry" })).toHaveCount(0);
    await page.screenshot({ path: shot("empty-visitor-desktop.png") });
    await expectNoDocumentOverflow(page);
  });

  test("feed error state is intentional with retry", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "owner", feedError: true });
    const err = page.locator('[data-role="atlas-error"]');
    await expect(err).toBeVisible();
    await expect(err).toContainText("Could not load this atlas");
    await expect(err.locator(".ca-btn", { hasText: "Try again" })).toBeVisible();
    await page.screenshot({ path: shot("error-atlas-desktop.png") });
    await expectNoDocumentOverflow(page);
  });
});

test.describe("Collection Atlas Phase 6 — Composer (device matrix)", () => {
  for (const vp of [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "tablet-port-820", width: 820, height: 1180 },
    { name: "phone-390", width: 390, height: 844 },
  ]) {
    test(`composer create is usable at ${vp.name}`, async ({ page }) => {
      await openAtlas(page, vp, { role: "owner" });
      // open the composer: masthead "Add entry" on ≥600 (label hidden on phone → FAB).
      if (vp.width >= 600) {
        await page.locator('[data-role="atlas-bar"] .ca-btn.primary', { hasText: "Add entry" }).click();
      } else {
        await page.locator(".ca-fab").click();
      }
      await expect(page.locator('[data-role="atlas-composer"]')).toBeVisible();
      await expect(page.locator(".ca-cinput.title")).toBeVisible();

      // "Add to atlas" gated until a title is present (text-first — no image needed).
      const add = page.locator(".ca-btn.primary", { hasText: "Add to atlas" });
      await expect(add).toBeDisabled();
      await page.locator(".ca-cinput.title").fill("A stress-test entry title that is quite long to check the composer title field wraps");
      await expect(add).toBeEnabled();

      // expand advanced fields — must not overflow.
      await page.locator(".ca-disclose .dh").click();
      await page.screenshot({ path: shot(`composer-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".ca-compose");
      expect(overflowers, `composer must not overflow at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);
    });
  }

  test("composer shows a friendly URL validation error", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "owner" });
    await page.locator('[data-role="atlas-bar"] .ca-btn.primary', { hasText: "Add entry" }).click();
    await expect(page.locator('[data-role="atlas-composer"]')).toBeVisible();
    await page.locator(".ca-cinput.title").fill("Entry with a bad URL");
    // switch source type to Link → URL field appears
    await page.locator(".ca-seg button", { hasText: "Link" }).first().click();
    const urlField = page.locator('.ca-cinput[placeholder="https://…"]');
    await expect(urlField).toBeVisible();
    await urlField.fill("not-a-url");
    await page.locator(".ca-btn.primary", { hasText: "Add to atlas" }).click();
    await expect(page.locator(".ca-cmsg")).toContainText("http");
    await page.screenshot({ path: shot("composer-url-error.png") });
  });
});

test.describe("Collection Atlas Phase 6 — Source cabinet (device matrix)", () => {
  for (const vp of [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "tablet-port-820", width: 820, height: 1180 },
    { name: "phone-390", width: 390, height: 844 },
  ]) {
    test(`source cabinet holds long rows at ${vp.name}`, async ({ page }) => {
      await openAtlas(page, vp, { role: "owner" });
      // navigate to the Sources view (legend on ≥600, tab bar on phone).
      if (vp.width >= 600) {
        await page.locator(".ca-legend button", { hasText: "Sources" }).click();
      } else {
        await page.locator(".ca-tabbar button", { hasText: "Sources" }).click();
      }
      await expect(page.locator(".ca-drawer").first()).toBeVisible();
      await expect(page.locator(".ca-src").first()).toBeVisible();
      await page.screenshot({ path: shot(`sources-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".ca-drawer");
      expect(overflowers, `source rows must not overflow at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);
    });
  }
});

test.describe("Collection Atlas Phase 6 — Entry Ledger (long content)", () => {
  for (const vp of [
    { name: "desktop-1440", width: 1440, height: 900 },
    { name: "tablet-port-820", width: 820, height: 1180 },
    { name: "phone-390", width: 390, height: 844 },
  ]) {
    test(`long-content ledger holds at ${vp.name}`, async ({ page }) => {
      await openAtlas(page, vp, { role: "owner" });
      await page.locator(".ca-plate", { hasText: "An Extremely Long Field Entry Title" }).first().click();
      await expect(page.locator('[data-role="entry-ledger"]')).toBeVisible();
      await expect(page.locator('[data-role="entry-ledger"] h1')).toContainText("An Extremely Long Field Entry Title");
      // the provenance record + a source stamp are present
      await expect(page.locator(".ca-record .ca-rrow").first()).toBeVisible();
      await page.screenshot({ path: shot(`ledger-long-${vp.name}.png`) });
      await expectNoDocumentOverflow(page);
      const overflowers = await findOverflowers(page, ".ca-ledger");
      expect(overflowers, `ledger must not overflow at ${vp.name}: ${JSON.stringify(overflowers)}`).toEqual([]);
    });
  }

  test("share-focus deep link opens the ledger directly", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "owner" }, "?focusPostId=8803");
    await expect(page.locator('[data-role="entry-ledger"]')).toBeVisible();
    await expect(page.locator('[data-role="entry-ledger"] h1')).toContainText("Weathering is a slow archive");
    await expectNoDocumentOverflow(page);
  });

  test("visitor ledger shows a neutral hidden-source count, not private titles", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "visitor" }, "?focusPostId=8801");
    await expect(page.locator('[data-role="entry-ledger"]')).toBeVisible();
    // res-note is owner_only → not returned to visitor → shown as a neutral count.
    await expect(page.locator('[data-role="entry-ledger"]')).not.toContainText("Wall statement (note)");
    await expect(page.locator(".ca-src.locked")).toContainText("more source");
    await page.screenshot({ path: shot("ledger-visitor-hidden-source.png") });
  });
});

test.describe("Collection Atlas Phase 6 — real Command Panel click-through", () => {
  async function openPanel(page: Page, term = "") {
    const launcher = page.locator(".rora-cmd-launcher__button");
    await expect(launcher).toBeVisible();
    await launcher.click();
    await expect(page.locator(".v-overlay-panel--command-panel").first()).toBeVisible();
    const input = page.locator('[data-role="command-panel-input"]');
    await expect(input).toBeVisible();
    if (term) await input.fill(term);
  }

  test("owner runs atlas commands through the panel and the atlas reacts", async ({ page }) => {
    await openAtlas(page, { width: 1440, height: 900 }, { role: "owner" });

    await openPanel(page, "entry");
    const newEntry = page.locator('[data-command-id="collection-atlas:new-entry"]');
    await expect(newEntry).toBeVisible();
    await expect(newEntry).toHaveAttribute("data-enabled", "true");
    const box = await newEntry.boundingBox();
    expect(box && box.height, "command row must have real height").toBeGreaterThan(20);
    await page.screenshot({ path: shot("command-panel-desktop.png") });

    // new-entry → composer opens
    await newEntry.click();
    await expect(page.locator('[data-role="atlas-composer"]')).toBeVisible();

    // open-sources → Sources legend becomes active
    await openPanel(page, "source cabinet");
    await page.locator('[data-command-id="collection-atlas:open-sources"]').click();
    await expect(page.locator(".ca-legend button.on", { hasText: "Sources" })).toBeVisible();

    // share-atlas → an honest toast confirms the copy
    await openPanel(page, "share");
    await page.locator('[data-command-id="collection-atlas:share-atlas"]').click();
    await expect(page.locator(".ca-toast")).toBeVisible();

    // view-setup → the setup panel opens
    await openPanel(page, "setup checklist");
    await page.locator('[data-command-id="collection-atlas:view-setup"]').click();
    await expect(page.locator(".ca-setup-list")).toBeVisible();
  });
});

test.describe("Collection Atlas Phase 6 — member / visitor cleanliness", () => {
  test("member phone: no owner chrome, private entry hidden, member entry visible", async ({ page }) => {
    await openAtlas(page, { width: 390, height: 844 }, { role: "member" });
    await page.screenshot({ path: shot("member-phone.png") });
    await expect(page.locator(".ca-tabbar")).toBeVisible();
    await expect(page.locator(".ca-fab")).toHaveCount(0);
    await expect(page.locator('[data-role="atlas-setup"]')).toHaveCount(0);
    await expect(page.locator(".ca-worktable")).not.toContainText("Private draft");
    await expect(page.locator(".ca")).toContainText("Members note");
    await expectNoDocumentOverflow(page);
  });

  test("visitor desktop: public only, no owner controls", async ({ page }) => {
    await openAtlas(page, { width: 1280, height: 800 }, { role: "visitor" });
    await page.screenshot({ path: shot("visitor-desktop.png") });
    await expect(page.locator(".ca")).toContainText("Tidewrack survey");
    await expect(page.locator(".ca")).not.toContainText("Private draft");
    await expect(page.locator(".ca")).not.toContainText("Members note");
    await expect(page.locator('[data-role="atlas-bar"] .ca-btn.primary', { hasText: "Add entry" })).toHaveCount(0);
    await expect(page.locator('[data-role="atlas-setup"]')).toHaveCount(0);
    await expectNoDocumentOverflow(page);
  });
});
