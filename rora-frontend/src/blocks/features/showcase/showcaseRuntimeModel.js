// SHOWCASE — pure runtime model (gallery_showcase.showcase_wall).
//
// URL coordinates, history stamping, page merging and the view-model mapping
// for the canonical Showcase runtime projection. No React and no DOM, so the
// whole navigation/adapter contract is unit-testable under plain node.

import { slugifySeries } from "./showcaseWork.js";

export const SHOWCASE_SECTIONS = Object.freeze(["wall", "works", "series", "materials", "about"]);

// `sets` is the historical section name. Showcase groups Works by a bounded
// Series FACET, never by a Set entity, so the canonical coordinate is `series`
// and the old name is accepted on the way in but never written back out.
const SECTION_ALIASES = Object.freeze({ sets: "series" });

export function canonicalShowcaseSection(value) {
  const raw = String(value || "").trim().toLowerCase();
  const mapped = SECTION_ALIASES[raw] || raw;
  return SHOWCASE_SECTIONS.includes(mapped) ? mapped : null;
}

// A self-Verse seals the browser Back button: `verseNav` parks a guard entry and
// re-parks it on every UNSTAMPED popstate, so an unstamped Back press is
// absorbed and the forward stack is destroyed. A recipe that owns real in-Verse
// history stamps its own entries so the guard lets them through — the same
// contract Channel Hub and Reader use.
export const SHOWCASE_HISTORY_STATE_KEY = "__showcaseSemanticV1";

// The router keeps its own bookkeeping in `history.state` (`idx` for the stack
// position, `key` for entry identity). Writing history directly and copying that
// object verbatim would leave two entries claiming one index, so a pushed entry
// takes the next index and a fresh key; a replaced entry keeps the current one.
export function nextShowcaseHistoryState(current, replace) {
  const base = current && typeof current === "object" ? { ...current } : {};
  if (!replace) {
    if (typeof base.idx === "number") base.idx += 1;
    if ("key" in base) base.key = Math.random().toString(36).slice(2, 10);
  }
  base[SHOWCASE_HISTORY_STATE_KEY] = true;
  return base;
}

export function isShowcaseHistoryState(state) {
  return Boolean(state && typeof state === "object" && state[SHOWCASE_HISTORY_STATE_KEY] === true);
}

const WORK_ID_RE = /^[1-9][0-9]*$/;
const SERIES_KEY_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

export function parseShowcaseUrl(search = "") {
  const params = new URLSearchParams(String(search || ""));
  const rawSection = String(params.get("sw") || params.get("section") || "wall").trim().toLowerCase();
  const rawSeries = String(params.get("series") || params.get("set") || "all").trim().toLowerCase();
  // `focusPostId` is the historical share coordinate. It is still READ so an
  // already-circulating link keeps opening the right work, and never written.
  const rawWork = String(params.get("work") || params.get("focusPostId") || "").trim();
  const section = canonicalShowcaseSection(rawSection);
  return {
    section: section || "wall",
    seriesKey: SERIES_KEY_RE.test(rawSeries) ? rawSeries : "all",
    workId: WORK_ID_RE.test(rawWork) ? rawWork : null,
  };
}

export function writeShowcaseUrl(currentUrl, state) {
  const url = new URL(String(currentUrl), "https://rora.invalid");
  const section = canonicalShowcaseSection(state?.section) || "wall";
  const seriesKey = SERIES_KEY_RE.test(String(state?.seriesKey || "")) ? String(state.seriesKey) : "all";
  const workId = WORK_ID_RE.test(String(state?.workId || "")) ? String(state.workId) : null;
  if (section === "wall") url.searchParams.delete("sw");
  else url.searchParams.set("sw", section);
  if (seriesKey === "all") url.searchParams.delete("series");
  else url.searchParams.set("series", seriesKey);
  if (workId) url.searchParams.set("work", workId);
  else url.searchParams.delete("work");
  // Retire the transient coordinates once Showcase owns the deep-open.
  url.searchParams.delete("focusPostId");
  url.searchParams.delete("section");
  url.searchParams.delete("set");
  return `${url.pathname}${url.search}${url.hash}`;
}

export function mergeShowcasePages(current, incoming) {
  const byId = new Map();
  for (const work of [...(current || []), ...(incoming || [])]) {
    if (work?.id) byId.set(String(work.id), work);
  }
  return [...byId.values()];
}

/**
 * Map one canonical runtime Work projection into the wall view model.
 *
 * The server projection is already sanitized and already carries the exact
 * image descriptor, so this is a shape mapping and nothing else: it never
 * invents a media URL, never resolves a Resource id, and never decides
 * visibility. `image.kind === "unavailable"` is preserved as a first-class state
 * so a protected legacy image or a moderated Resource renders as an explicit
 * tombstone rather than a broken picture.
 */
export function normalizeRuntimeWork(entry) {
  if (!entry || typeof entry !== "object") return null;
  const showcase = entry.showcase && typeof entry.showcase === "object" ? entry.showcase : {};
  const series = String(showcase.series || "").trim();
  const image = entry.image && typeof entry.image === "object" ? entry.image : { kind: "unavailable", reason: "no_media" };
  return {
    id: String(entry.id ?? ""),
    title: String(showcase.title || "").trim() || "Untitled work",
    statement: String(showcase.statement || "").trim(),
    medium: String(showcase.medium || "").trim(),
    year: String(showcase.year || "").trim(),
    series,
    seriesKey: series ? slugifySeries(series) : "",
    credits: String(showcase.credits || "").trim(),
    featured: showcase.featured === true,
    displayOrder: Number.isFinite(showcase.displayOrder) ? showcase.displayOrder : null,
    publishedAt: showcase.publishedAt || entry.createdAt || null,
    resourceIds: Array.isArray(showcase.resourceIds) ? showcase.resourceIds.map(String) : [],
    coverResourceId: showcase.coverResourceId ? String(showcase.coverResourceId) : null,
    client: String(showcase.client || "").trim(),
    location: String(showcase.location || "").trim(),
    dimensions: String(showcase.dimensions || "").trim(),
    processNote: String(showcase.processNote || "").trim(),
    image,
    capabilities: { canShare: entry.capabilities?.canShare === true },
    share: entry.share || null,
    visibility: String(entry.visibility || "public"),
    // Server-owned. The surface never increments it locally beyond echoing what
    // the view call returned.
    viewCount: Math.max(0, Number(entry.viewCount) || 0),
    // The CAS coordinate every owner mutation must echo back. A missing value
    // means the surface must refetch before it may edit.
    updatedAt: entry.updatedAt || null,
    artist: entry.artist || null,
    // Release 2.2.19k: the projection as it came, so the one stat adapter (main/feed/recipeStats.js) can read the
    // star/comment/share counts when the server adds them. Nothing here reads it.
    raw: entry,
  };
}

export function normalizeRuntimeWorks(entries) {
  if (!Array.isArray(entries)) return [];
  return entries.map(normalizeRuntimeWork).filter((work) => work && work.id);
}

/**
 * The wall's lead Work.
 *
 * Featured is a server-owned zero-or-one invariant, so the surface reads the
 * canonical id from the summary instead of sorting booleans and hoping. When
 * the lead is not in the loaded page there simply is no hero yet — the wall
 * never promotes an arbitrary substitute and calls it "Featured".
 */
export function resolveFeaturedWork(works, summary) {
  const featuredId = summary?.featuredWorkId ? String(summary.featuredWorkId) : null;
  if (!featuredId) return null;
  return (works || []).find((work) => String(work.id) === featuredId) || null;
}

/** Series facets straight from the whole-Verse summary, never from a page. */
export function summarySeriesFacets(summary) {
  const rows = Array.isArray(summary?.series) ? summary.series : [];
  return rows
    .map((row) => ({
      series: String(row?.series || ""),
      seriesKey: slugifySeries(String(row?.series || "")),
      count: Number(row?.count) || 0,
    }))
    .filter((facet) => facet.series && facet.seriesKey);
}

export function draftForWork(work = null) {
  return {
    title: work?.title || "",
    statement: work?.statement || "",
    medium: work?.medium || "",
    year: work?.year || "",
    series: work?.series || "",
    credits: work?.credits || "",
    visibility: work?.visibility || "public",
    client: work?.client || "",
    location: work?.location || "",
    dimensions: work?.dimensions || "",
    processNote: work?.processNote || "",
    displayOrder: work?.displayOrder == null ? "" : String(work.displayOrder),
    resourceIds: Array.isArray(work?.resourceIds) ? work.resourceIds.map(String) : [],
    // A newly chosen file stays browser-local until it is staged. Existing works
    // only ever carry the durable Resource id.
    coverResourceId: work?.coverResourceId || null,
  };
}
