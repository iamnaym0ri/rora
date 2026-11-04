// SHOWCASE — frontend work data adapter (gallery_showcase.showcase_wall, Phase 3).
//
// Normalizes a Feed V2 post into a Showcase "work" — a framed visual piece with
// a title, statement, medium/year, series, credits, featured placement, display
// order, and attached Resource Core material ids. It mirrors the discipline of
// the Reader adapter (reader/readerWork.js) but for an image-first surface.
//
// The feed item/list endpoints expose a sanitized top-level `showcase`
// projection (verseService.js: projectShowcaseMetadata) PLUS the raw `metadata`.
// Precedence is:
//   1. top-level post.showcase      (Phase 1 projection — trusted, sanitized)
//   2. post.metadata?.showcase      (raw metadata fallback)
//   3. generic post fields          (so a stray non-showcase post never crashes)
//
// SAFETY: `coverResourceId` is carried as an id only — it is NEVER resolved into
// a URL here. Cover/media URLs come exclusively from existing post media fields,
// so a private resource can never leak through the adapter. `resourceIds` are
// ids only.
//
// Pure module (no React / no DOM) so it can be unit-tested under plain node
// (backend-logic/tests/showcaseWorkAdapterContract.mjs).

const TITLE_MAX = 200;
const STATEMENT_MAX = 1200;

export function slugifySeries(value) {
  const s = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "";
}

function asString(value, max) {
  const s = String(value ?? "").trim();
  return max ? s.slice(0, max) : s;
}

function firstLine(text, max = TITLE_MAX) {
  const line = String(text || "")
    .split(/\n/)
    .map((l) => l.trim())
    .find(Boolean);
  return (line || "").slice(0, max);
}

// The feed projection puts a sanitized object at post.showcase; the raw metadata
// lives at post.metadata.showcase. Prefer the projection.
function showcaseSlice(post) {
  if (post && typeof post.showcase === "object" && post.showcase) return post.showcase;
  const md = post && typeof post.metadata === "object" ? post.metadata : null;
  if (md && typeof md.showcase === "object" && md.showcase) return md.showcase;
  return null;
}

// Collect display media URLs from the existing post/media fields ONLY. Never
// touches resource ids. Mirrors the generic feed's media extraction so a normal
// image-dominant post renders as a framed work.
export function collectMediaUrls(post) {
  const urls = [];
  if (Array.isArray(post?.mediaUrls)) {
    for (const entry of post.mediaUrls) {
      const value = String(entry || "").trim();
      if (value) urls.push(value);
    }
  }
  if (!urls.length && Array.isArray(post?.media)) {
    for (const entry of post.media) {
      const value = String(entry?.url || entry?.src || entry?.image || "").trim();
      if (value) urls.push(value);
    }
  }
  if (!urls.length) {
    [
      post?.coverUrl,
      post?.cover_url,
      post?.imageUrl,
      post?.image_url,
      post?.thumbUrl,
      post?.thumb_url,
    ].forEach((entry) => {
      const value = String(entry || "").trim();
      if (value) urls.push(value);
    });
  }
  return [...new Set(urls)];
}

function pickAuthor(post) {
  const a = post?.author && typeof post.author === "object" ? post.author : {};
  const name = String(
    a.displayName || a.name || a.username || post?.authorName || ""
  ).trim();
  const avatar = a.pfp || a.avatar || a.avatarUrl || a.image || null;
  return { name: name || "Artist", avatar, raw: a };
}

function captionText(post) {
  return String(
    post?.text ||
    post?.content ||
    post?.text_content ||
    post?.textContent ||
    post?.caption ||
    post?.caption_raw ||
    post?.captionRaw ||
    ""
  ).trim();
}

function coerceFeatured(value) {
  if (value === true) return true;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    return v === "true" || v === "1" || v === "yes";
  }
  if (typeof value === "number") return value === 1;
  return false;
}

function coerceOrder(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Normalize one feed post into a Showcase work. Never throws; returns a stable
// shape even for a sparse post. A work without media is still valid (it renders
// a plaque-only frame) so the surface never blanks on a partial row.
export function normalizeWork(post) {
  if (!post || typeof post !== "object") return null;
  const sc = showcaseSlice(post) || {};
  const caption = captionText(post);

  // Title fallback may use the post caption/text, but a single caption line is
  // chosen (not the whole body) so the wall never reads like a caption feed.
  const title =
    asString(sc.title, TITLE_MAX) ||
    asString(post.title, TITLE_MAX) ||
    firstLine(caption) ||
    "Untitled work";

  const statement = asString(sc.statement, STATEMENT_MAX);
  const series = asString(sc.series, 120);
  const mediaUrls = collectMediaUrls(post);

  const resourceIds = Array.isArray(sc.resourceIds)
    ? sc.resourceIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  const publishedAt =
    sc.publishedAt ||
    post.publishedAt ||
    post.createdAt ||
    post.created_at ||
    null;

  return {
    id: String(post.id ?? post.postId ?? ""),
    title,
    statement,
    medium: asString(sc.medium, 120),
    year: asString(sc.year, 20),
    series,
    seriesKey: series ? slugifySeries(series) : "",
    credits: asString(sc.credits, 500),
    featured: coerceFeatured(sc.featured),
    displayOrder: coerceOrder(sc.displayOrder),
    publishedAt,
    resourceIds,
    // id ONLY — never resolved to a URL here (see file header).
    coverResourceId: sc.coverResourceId ? String(sc.coverResourceId) : null,
    client: asString(sc.client, 120),
    location: asString(sc.location, 120),
    dimensions: asString(sc.dimensions, 120),
    processNote: asString(sc.processNote, 1200),
    // cover/media come from post media fields only.
    coverUrl: mediaUrls[0] || "",
    mediaUrls,
    caption,
    capabilities: { canShare: post.capabilities?.canShare === true },
    share: post.share || null,
    visibility: String(post.visibility || "public"),
    author: pickAuthor(post),
    rawPost: post,
  };
}

export function normalizeWorks(posts) {
  if (!Array.isArray(posts)) return [];
  return posts.map(normalizeWork).filter((w) => w && w.id);
}

function publishedTime(work) {
  const t = work?.publishedAt ? new Date(work.publishedAt).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
}

function orderValue(work) {
  return Number.isFinite(work?.displayOrder) ? work.displayOrder : Number.POSITIVE_INFINITY;
}

// Canonical wall ordering: featured first, then ascending displayOrder
// (owner-curated), then newest publishedAt as the fallback. Stable + pure.
export function sortWorks(works) {
  return [...(works || [])].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const ao = orderValue(a);
    const bo = orderValue(b);
    if (ao !== bo) return ao - bo;
    return publishedTime(b) - publishedTime(a);
  });
}

// All explicitly-featured works, in wall order.
export function featuredWorks(works) {
  return sortWorks((works || []).filter((w) => w.featured));
}

// The single hero work: prefer an owner-featured piece, else the first work in
// wall order. `featured` means owner-selected, never "trending".
export function featuredWork(works) {
  const sorted = sortWorks(works);
  const explicit = sorted.find((w) => w.featured);
  return explicit || sorted[0] || null;
}

// Distinct series facets discovered from the works (works with no series are
// not counted). Returns [{ series, seriesKey, count }] sorted by count desc then
// name. Used by the sets/series strip.
export function buildSeriesFacets(works) {
  const counts = new Map();
  const labels = new Map();
  for (const w of works || []) {
    if (!w.seriesKey) continue;
    counts.set(w.seriesKey, (counts.get(w.seriesKey) || 0) + 1);
    if (!labels.has(w.seriesKey)) labels.set(w.seriesKey, w.series);
  }
  const facets = [];
  for (const [key, count] of counts.entries()) {
    facets.push({ series: labels.get(key) || key, seriesKey: key, count });
  }
  facets.sort((a, b) => (b.count - a.count) || a.series.localeCompare(b.series));
  return facets;
}

// Filter works by seriesKey; `all` (or null/empty) returns everything, in wall
// order.
export function worksForSeries(works, seriesKey) {
  const sorted = sortWorks(works);
  if (!seriesKey || seriesKey === "all") return sorted;
  return sorted.filter((w) => w.seriesKey === seriesKey);
}

// Group works into series "lanes" (gallery rooms). Works that belong to a series
// come first as named lanes (in facet order); ungrouped works fall into a final
// untitled lane so nothing is ever hidden. Returns [{ series, seriesKey, works }].
export function groupWorksBySeries(works) {
  const sorted = sortWorks(works);
  const facets = buildSeriesFacets(sorted);
  const lanes = facets.map((f) => ({
    series: f.series,
    seriesKey: f.seriesKey,
    works: sorted.filter((w) => w.seriesKey === f.seriesKey),
  }));
  const ungrouped = sorted.filter((w) => !w.seriesKey);
  if (ungrouped.length) {
    lanes.push({ series: "", seriesKey: "", works: ungrouped });
  }
  return lanes;
}

export function formatWorkDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// "Oil on canvas · 2024" — the plaque line under a work. Either part may be
// blank; the separator only appears when both are present.
export function mediumYearLine(work) {
  const parts = [work?.medium, work?.year].map((p) => String(p || "").trim()).filter(Boolean);
  return parts.join(" · ");
}
