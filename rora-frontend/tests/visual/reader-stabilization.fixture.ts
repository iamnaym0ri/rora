// Reader frontend stabilization — shared fixture harness.
//
// Fixture-only. It mounts the REAL Reader runtime (readerArchiveBlock +
// useReaderRuntime + ReaderView + ReaderComposer + ReaderReferenceShelf +
// ReaderDialog) against the canonical Reader endpoints with deterministic
// synthetic content, so every certification spec in this pass drives the same
// surface an owner and a member actually get.
//
// It never reads or writes production data and is excluded from the production
// bundle (tests/ is outside the Vite build graph).

import { Page, Route } from "@playwright/test";
import { createRequire } from "node:module";
import { mockAuthenticatedApi, waitForAppReady } from "./helpers";

const require = createRequire(import.meta.url);
const compiler = require("../../../backend-logic/verseArch/templateCompiler/index.cjs");

export const VERSE_ID = 990_881;
export const SLUG = "reader-stabilization";

// The compiler caps the archive name at 40 chars and the tagline at 100
// (validator.cjs), so the worst legitimate case is exactly the ceiling.
export const LONG_NAME = "Provisional Marginalia Working Archive";
export const LONG_DESC =
  "An overlong archival descriptor used to prove wrapping and measure at every single breakpoint.";

function compileFixture(overrides: Record<string, unknown> = {}) {
  const config = {
    name: "The Ink Archive",
    slug: SLUG,
    tagline: "A quiet archive of essays, papers and the sources behind them.",
    description: "A quiet archive of essays, papers and the sources behind them.",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#c2a35e" },
    archetype: "editorial_journal",
    recipe: "reader",
    variant: "research_archive",
    recipeStarter: "research_archive",
    ...overrides,
  };
  const compiled = compiler.compileVersePayload("aesthetic_club", config, { verseId: VERSE_ID });
  if (!compiled.valid) throw new Error(`compile failed: ${(compiled.errors || []).join("; ")}`);
  const validated = compiler.validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) throw new Error(`validate failed: ${(validated.errors || []).join("; ")}`);
  return validated.payload;
}

const PAYLOAD = compileFixture();
const PAYLOAD_LONG = compileFixture({ name: LONG_NAME, tagline: LONG_DESC, description: LONG_DESC });

const AUTHOR = { displayName: "E. Marchetti", username: "emarchetti", pfp: "" };

const LONG_BODY = [
  "Every archive keeps two kinds of memory: the record it publishes and the sources it can still point at.",
  "The reading measure of a long paragraph is the single clearest signal of whether a surface was designed for reading or for scanning, which is why this fixture carries a genuinely long paragraph rather than a placeholder sentence that would never exercise the line length at any viewport at all.",
  "A third paragraph keeps the drop cap, the paragraph rhythm and the bottom rule honest.",
].join("\n\n");

export function work(
  id: number,
  title: string,
  topic: string,
  opts: Partial<{
    excerpt: string; body: string; featured: boolean; visibility: string;
    resourceIds: string[]; sourceLabel: string; publishedAt: string; archivedAt: string;
  }> = {},
) {
  const reader: Record<string, unknown> = {
    kind: "work",
    title,
    excerpt: opts.excerpt ?? `A short abstract introducing “${title}”.`,
    topic,
    topicKey: topic.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    featured: opts.featured ?? false,
    publishedAt: opts.publishedAt ?? "2026-06-20T10:00:00.000Z",
    resourceIds: opts.resourceIds ?? [],
    coverResourceId: null,
    sourceLabel: opts.sourceLabel ?? "",
  };
  if (opts.archivedAt) reader.archivedAt = opts.archivedAt;
  return {
    id,
    text: opts.body ?? LONG_BODY,
    visibility: opts.visibility ?? "public",
    createdAt: reader.publishedAt,
    updatedAt: "2026-06-20T10:00:00.000Z",
    author: AUTHOR,
    reader,
    metadata: { reader },
  };
}

export const WORKS = [
  work(9001, "Open Methods in Quiet Systems", "Papers", {
    featured: true, resourceIds: ["res-pdf", "res-note"], sourceLabel: "Working Paper, Vol. 2",
  }),
  work(9002, "Marginalia as Method", "Essays", { resourceIds: ["res-link"] }),
  work(9003, "Notes Toward a Reference Shelf", "Notes", {}),
  work(9004, "Internal Draft", "Notes", { visibility: "private" }),
  work(9005, "For Members Only", "Essays", { visibility: "followers" }),
];

export const ARCHIVED_WORKS = [
  work(9101, "Withdrawn Preprint", "Papers", { archivedAt: "2026-07-01T10:00:00.000Z" }),
];

// A deliberately long, realistic Resource label — this is the content that used
// to paint hundreds of pixels outside the rail.
export const LONG_RESOURCE_TITLE =
  "Primary Source Paper (1974 reprint, annotated by the Marginalia Working Group, second corrected impression)";
export const LONG_RESOURCE_DESC =
  "The complete scanned paper with the working group's annotations, including the corrected appendix tables.";

export const RESOURCES = [
  {
    id: "res-pdf", resourceType: "pdf", title: LONG_RESOURCE_TITLE, description: LONG_RESOURCE_DESC,
    url: null, visibility: "public", metadata: {}, status: "active", moderationStatus: "clean",
  },
  {
    id: "res-link", resourceType: "link", title: "Source Link", description: "A public source link.",
    url: "https://example.com/source", visibility: "public", metadata: {}, status: "active", moderationStatus: "clean",
  },
  {
    id: "res-note", resourceType: "text", title: "Member Note",
    description: "A members-only note used for the text-note overlay.",
    url: null, visibility: "members", metadata: { body: "A note visible only to members." },
    status: "active", moderationStatus: "clean",
  },
  {
    id: "res-file", resourceType: "file", title: "Field Recording Index", description: "A supporting file.",
    url: null, visibility: "public", metadata: {}, status: "active", moderationStatus: "clean",
  },
  {
    id: "res-image", resourceType: "image", title: "Plate IV", description: "A scanned plate.",
    url: null, visibility: "public", metadata: {}, status: "active", moderationStatus: "clean",
  },
];

export type ReaderRole = "owner" | "member" | "visitor";

export type ReaderMockOptions = {
  longIdentity?: boolean;
  /** Hold the works request open so the loading state can be observed. */
  holdWorks?: boolean;
  /** Hold the resources request open. */
  holdResources?: boolean;
  worksFail?: boolean;
  resourcesFail?: boolean;
  runtimeFail?: boolean;
  emptyWorks?: boolean;
  emptyResources?: boolean;
  worksNextCursor?: string | null;
  nextWorks?: Array<Record<string, unknown>>;
  resourcesNextCursor?: string | null;
  nextResources?: Array<Record<string, unknown>>;
  /** Reject every mutation with this status/code. */
  mutationStatus?: number;
  mutationCode?: string;
  mutationError?: string;
  /** Delay every mutation response by this many ms so pending is observable. */
  mutationDelayMs?: number;
};

const never = new Promise<void>(() => {});

export async function mockReaderApi(page: Page, role: ReaderRole = "owner", options: ReaderMockOptions = {}) {
  const payload = options.longIdentity ? PAYLOAD_LONG : PAYLOAD;
  const visible = role === "owner"
    ? WORKS
    : role === "member"
      ? WORKS.filter((w) => w.visibility !== "private")
      : WORKS.filter((w) => w.visibility === "public");
  const works = options.emptyWorks ? [] : visible;
  const resourceSet = role === "owner" ? RESOURCES : RESOURCES.filter((r) => r.visibility === "public");
  const resources = options.emptyResources ? [] : resourceSet;

  await page.route("**/verses/resolve/**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ verseId: VERSE_ID }) }));

  await page.route("**/verses/enter/**", (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        verse: {
          ...payload, id: VERSE_ID, verse_id: VERSE_ID, slug: SLUG,
          owner_user_id: 1001, member_count: 4, rooms: [], members: [],
        },
        manifest: payload.manifest,
        subAcc: role === "visitor" ? null : {
          id: role === "owner" ? 9001 : 9002,
          versetype: "self_verse",
          username: role === "owner" ? "visual_user" : "reader_guest",
          membership: { role },
          profiledata: {
            username: role === "owner" ? "visual_user" : "reader_guest",
            name: role === "owner" ? "E. Marchetti" : "Reader Guest",
          },
        },
      }),
    }));

  await page.route(`**/verses/${VERSE_ID}/recipeState`, (route: Route) =>
    route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ recipe_state: { setup_tasks: [], reads: [], latest_message_at: [], pins: [], dismissed_suggestions: [] } }),
    }));

  await page.route(`**/verses/${VERSE_ID}/reader/runtime`, async (route: Route) => {
    if (options.runtimeFail) {
      return route.fulfill({
        status: 503, contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "Reader request failed.", code: "READER_INTERNAL_ERROR" }),
      });
    }
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        runtime: {
          verseId: VERSE_ID,
          recipeInstanceId: "reader-stabilization-instance",
          identity: {
            title: options.longIdentity ? LONG_NAME : "The Ink Archive",
            description: options.longIdentity ? LONG_DESC : "A quiet archive of essays, papers and the sources behind them.",
            curator: { displayName: "E. Marchetti", avatar: null, subaccountId: 9001 },
          },
          capabilities: {
            canManageWorks: role === "owner",
            canEditArchiveIdentity: role === "owner",
            canShare: true,
          },
        },
      }),
    });
  });

  await page.route(`**/verses/${VERSE_ID}/reader/works**`, async (route: Route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const segments = url.pathname.split("/").filter(Boolean);
    const worksIndex = segments.indexOf("works");
    const workId = segments[worksIndex + 1] || "";
    const operation = segments[worksIndex + 2] || "";

    if (workId && method !== "GET") {
      if (options.mutationDelayMs) await new Promise((r) => setTimeout(r, options.mutationDelayMs));
      if (options.mutationStatus) {
        return route.fulfill({
          status: options.mutationStatus, contentType: "application/json",
          body: JSON.stringify({
            ok: false,
            error: options.mutationError || "This work changed elsewhere. Your draft was kept.",
            code: options.mutationCode || "READER_STALE_WRITE",
          }),
        });
      }
      const base = [...WORKS, ...ARCHIVED_WORKS].find((w) => String(w.id) === workId) || WORKS[0];
      const payloadJson = route.request().postDataJSON() || {};
      const reader: Record<string, unknown> = { ...(base.reader as Record<string, unknown>) };
      if (method === "PATCH") Object.assign(reader, payloadJson.changes?.reader || {});
      if (operation === "feature") reader.featured = payloadJson.featured === true;
      if (operation === "archive") { reader.featured = false; reader.archivedAt = "2026-08-05T10:00:00.000Z"; }
      if (operation === "restore") { reader.featured = false; delete reader.archivedAt; }
      const saved = { ...base, reader, metadata: { reader }, updatedAt: "2026-08-05T10:00:01.000Z" };
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, work: saved }) });
    }

    if (workId && method === "GET") {
      // The item boundary fails closed exactly like the server: a denied,
      // archived-for-non-owner, or missing work is one indistinguishable 404.
      const readable = role === "owner" ? [...WORKS, ...ARCHIVED_WORKS] : visible;
      const found = readable.find((w) => String(w.id) === workId);
      return route.fulfill({
        status: found ? 200 : 404, contentType: "application/json",
        body: JSON.stringify(found ? { ok: true, work: found } : { ok: false, error: "Work not found.", code: "READER_WORK_NOT_FOUND" }),
      });
    }

    const lifecycle = url.searchParams.get("lifecycle") || "active";
    if (lifecycle === "archived") {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, works: role === "owner" ? ARCHIVED_WORKS : [], nextCursor: null, meta: { countKind: "loaded" } }),
      });
    }
    if (options.holdWorks) { await never; return undefined; }
    if (options.worksFail) {
      return route.fulfill({
        status: 503, contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "Reader request failed.", code: "READER_INTERNAL_ERROR" }),
      });
    }
    const cursored = Boolean(url.searchParams.get("cursor"));
    const pageWorks = cursored ? (options.nextWorks || []) : works;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true, works: pageWorks,
        nextCursor: cursored ? null : (options.worksNextCursor || null),
        meta: { countKind: "loaded", count: pageWorks.length },
      }),
    });
  });

  await page.route("**/verses/feed/item**", (route: Route) => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get("postId");
    const post = WORKS.find((w) => String(w.id) === String(id)) || WORKS[0];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ post }) });
  });

  await page.route("**/verses/feed**", (route: Route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: works, nextCursor: null }) }));

  await page.route("**/verses/**/resources**", async (route: Route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/access")) {
      return route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ ok: true, access: { url: "https://example.com/source" } }),
      });
    }
    if (options.holdResources) { await never; return undefined; }
    if (options.resourcesFail) {
      return route.fulfill({
        status: 503, contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "Resource request failed." }),
      });
    }
    const cursored = Boolean(url.searchParams.get("cursor"));
    const pageResources = cursored ? (options.nextResources || []) : resources;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        ok: true, resources: pageResources,
        nextCursor: cursored ? null : (options.resourcesNextCursor || null),
        meta: { countKind: "loaded", count: pageResources.length },
        viewer: { viewerCanManage: role === "owner" },
      }),
    });
  });
}

export async function openReader(
  page: Page,
  viewport: { width: number; height: number },
  role: ReaderRole = "owner",
  options: ReaderMockOptions = {},
  query = "",
) {
  await page.setViewportSize(viewport);
  await mockAuthenticatedApi(page);
  await mockReaderApi(page, role, options);
  await page.goto(`/verse/${SLUG}/feed${query}`);
  // A held dependency never reaches network idle, so the loading scenarios
  // wait for the surface itself instead.
  if (options.holdWorks || options.holdResources) {
    await page.waitForLoadState("domcontentloaded");
    await page.locator(".rd").first().waitFor({ state: "visible", timeout: 30_000 });
  } else {
    await waitForAppReady(page, ".rd");
  }
  return page;
}

/** Document-level horizontal overflow, measured rather than eyeballed. */
export async function horizontalOverflow(page: Page) {
  return page.evaluate(() => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    bodyScroll: document.body.scrollWidth,
  }));
}

/** WCAG 2.x relative-luminance contrast between two rendered colours. */
export const CONTRAST_HELPERS = `
  function parseRgb(value) {
    const m = String(value).match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const parts = m[1].split(/[\\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  }
  function over(fg, bg) {
    if (fg.a >= 1) return fg;
    return { r: fg.a * fg.r + (1 - fg.a) * bg.r, g: fg.a * fg.g + (1 - fg.a) * bg.g, b: fg.a * fg.b + (1 - fg.a) * bg.b, a: 1 };
  }
  function lum(c) {
    const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function effectiveBackground(el) {
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = parseRgb(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0) {
        if (bg.a >= 1) return bg;
        const under = effectiveBackground(node.parentElement || document.body);
        return over(bg, under);
      }
      node = node.parentElement;
    }
    return { r: 10, g: 9, b: 8, a: 1 };
  }
  function contrastOf(el) {
    const style = getComputedStyle(el);
    // Start at the element itself: a control that paints its own bed (a
    // selected chip, a segmented pill) must be measured against that bed, not
    // against the surface behind it.
    const bg = effectiveBackground(el);
    const fg = over(parseRgb(style.color), bg);
    const a = lum(fg); const b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    return { ratio: Math.round(ratio * 100) / 100, size, weight, large, required: large ? 3 : 4.5 };
  }
`;
