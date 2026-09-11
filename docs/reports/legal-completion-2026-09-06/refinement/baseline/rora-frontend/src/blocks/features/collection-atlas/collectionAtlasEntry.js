// COLLECTION ATLAS — frontend entry adapter (boards_collections.collection_atlas,
// Phase 3).
//
// Normalizes a Feed V2 post into an "atlas entry" — a sourced reference card with
// a title, note, section, tags, provenance (source type/label/url/credit/captured)
// and attached Resource Core material ids. It mirrors the discipline of the Reader
// (reader/readerWork.js) and Showcase (showcase/showcaseWork.js) adapters.
//
// The feed item/list endpoints expose a sanitized top-level `collectionAtlas`
// projection (verseService.js: projectCollectionAtlasMetadata) PLUS the raw
// `metadata`. Precedence — exactly the blueprint §3 read order:
//   1. post.collectionAtlas          (Phase 1 projection — trusted, sanitized)
//   2. post.metadata?.collectionAtlas (raw metadata fallback)
//   3. generic post fields           (degraded fallback only — a stray non-atlas
//                                      post never crashes the worktable)
//
// SAFETY: `resourceIds` and `coverResourceId` are carried as IDS ONLY — they are
// NEVER resolved into URLs here. Cover/media URLs come exclusively from the post's
// own media fields, so a private resource can never leak through the adapter.
//
// Pure module (no React / no DOM) so it can be unit-tested under plain node
// (backend-logic/tests/collectionAtlasFrontendSourceContract.mjs).

const TITLE_MAX = 200;
const NOTE_MAX = 1200;
const DEFAULT_SECTION_KEY = "uncategorized";
const DEFAULT_SECTION_LABEL = "Uncategorized";

// The eight source types the metadata contract allows (collectionAtlasMetadata.js
// COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES). Anything else normalizes to "other".
export const ATLAS_SOURCE_TYPES = Object.freeze([
  "note", "link", "image", "file", "resource", "saved", "reference", "other",
]);
const SOURCE_TYPE_SET = new Set(ATLAS_SOURCE_TYPES);

// Presentation metadata per source type — icon token (mapped to a lucide icon in
// the components) + human label. Used for the plate stamp and cabinet rows.
export const ATLAS_SOURCE_META = Object.freeze({
  note:      { icon: "type",     label: "Note" },
  link:      { icon: "link",     label: "Link" },
  image:     { icon: "image",    label: "Image" },
  file:      { icon: "file",     label: "File" },
  resource:  { icon: "folder",   label: "Resource" },
  saved:     { icon: "bookmark", label: "Saved" },
  reference: { icon: "quote",    label: "Reference" },
  other:     { icon: "file",     label: "Source" },
});

// The cartographic hues assigned to regions in first-seen order (viridian, slate,
// members-gold, private-clay, field-green). Deterministic so a section keeps its
// colour across renders. The synthetic "all" region uses the amber stamp.
export const ATLAS_REGION_COLORS = Object.freeze([
  "#5ba081", "#84a0c6", "#c7a552", "#c58a72", "#b6c690", "#7fb8a6", "#c8996a",
]);
export const ATLAS_ALL_COLOR = "#bf7440";

// glyph tokens cycled onto regions (mapped to lucide icons in the components).
const REGION_GLYPHS = ["image", "layers", "ruler", "quote", "mapPin", "compass", "grid"];
const BAND_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function isPlainObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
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

export function slugifySection(value) {
  const s = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "";
}

function coerceBool(value) {
  if (value === true) return true;
  if (typeof value === "string") {
    const v = value.trim().toLowerCase();
    return v === "true" || v === "1" || v === "yes";
  }
  if (typeof value === "number") return value === 1;
  return false;
}

function coerceFinite(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeSourceType(value) {
  const v = asString(value).toLowerCase();
  return SOURCE_TYPE_SET.has(v) ? v : "note";
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const t of raw) {
    const s = asString(t, 40);
    if (!s) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= 16) break;
  }
  return out;
}

// The projection lives at post.collectionAtlas; the raw metadata at
// post.metadata.collectionAtlas. Prefer the sanitized projection.
function atlasSlice(post) {
  if (isPlainObject(post?.collectionAtlas)) return post.collectionAtlas;
  const md = isPlainObject(post?.metadata) ? post.metadata : null;
  if (md && isPlainObject(md.collectionAtlas)) return md.collectionAtlas;
  return null;
}

// Collect display media URLs from the post/media fields ONLY. Never touches
// resource ids (blueprint §4 signed-URL safety). Mirrors the generic feed's media
// extraction so an ordinary image post still renders as an image plate.
export function collectMediaUrls(post) {
  const urls = [];
  if (Array.isArray(post?.mediaUrls)) {
    for (const entry of post.mediaUrls) {
      const v = String(entry || "").trim();
      if (v) urls.push(v);
    }
  }
  if (!urls.length && Array.isArray(post?.media)) {
    for (const entry of post.media) {
      const v = String(entry?.url || entry?.src || entry?.image || "").trim();
      if (v) urls.push(v);
    }
  }
  if (!urls.length) {
    [post?.coverUrl, post?.cover_url, post?.imageUrl, post?.image_url, post?.thumbUrl, post?.thumb_url]
      .forEach((entry) => {
        const v = String(entry || "").trim();
        if (v) urls.push(v);
      });
  }
  return [...new Set(urls)];
}

function pickAuthor(post) {
  const a = isPlainObject(post?.author) ? post.author : {};
  const name = String(a.displayName || a.name || a.username || post?.authorName || "").trim();
  const avatar = a.pfp || a.avatar || a.avatarUrl || a.image || null;
  return { name: name || "Curator", avatar, raw: a };
}

function captionText(post) {
  return String(
    post?.text || post?.content || post?.text_content || post?.textContent ||
    post?.caption || post?.caption_raw || post?.captionRaw || ""
  ).trim();
}

// Derive the visual KIND that drives plate rendering, so text/link/file entries
// look intentional and never a broken image well:
//   image     — has display media (regardless of declared source type)
//   reference — a quoted source (rendered in italic quote type)
//   link      — an external citation
//   file      — a file/pdf/resource-backed entry
//   note      — the default: a written plate
export function entryKind(sourceType, mediaUrls) {
  if (Array.isArray(mediaUrls) && mediaUrls.length) return "image";
  const t = normalizeSourceType(sourceType);
  if (t === "image") return "image"; // declared image with no media → still image kind (renders placeholder well)
  if (t === "reference") return "reference";
  if (t === "link") return "link";
  if (t === "file" || t === "resource") return "file";
  return "note";
}

// Normalize one feed post into an atlas entry. Never throws; returns a stable
// shape even for a sparse post. A text-only entry (no media) is fully valid — it
// renders a `.noimg` plate.
export function normalizeAtlasEntry(post) {
  if (!isPlainObject(post)) return null;
  const at = atlasSlice(post) || {};
  const caption = captionText(post);

  const title =
    asString(at.title, TITLE_MAX) ||
    asString(post.title, TITLE_MAX) ||
    firstLine(caption) ||
    "Untitled entry";

  const note = asString(at.note, NOTE_MAX) || (atlasSlice(post) ? "" : caption.slice(0, NOTE_MAX));

  const sectionLabelRaw = asString(at.sectionLabel, 120);
  const sectionKey = slugifySection(at.sectionKey) || (sectionLabelRaw ? slugifySection(sectionLabelRaw) : DEFAULT_SECTION_KEY) || DEFAULT_SECTION_KEY;
  const sectionLabel = sectionLabelRaw || (sectionKey === DEFAULT_SECTION_KEY ? DEFAULT_SECTION_LABEL : deriveLabel(sectionKey));

  const mediaUrls = collectMediaUrls(post);
  const sourceType = normalizeSourceType(at.sourceType);

  const resourceIds = Array.isArray(at.resourceIds)
    ? at.resourceIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  return {
    id: String(post.id ?? post.postId ?? ""),
    postId: String(post.id ?? post.postId ?? ""),
    title,
    note,
    sectionKey,
    sectionLabel,
    tags: normalizeTags(at.tags),
    sourceType,
    sourceLabel: asString(at.sourceLabel, 160) || null,
    sourceUrl: asString(at.sourceUrl, 2000) || null,
    credit: asString(at.credit, 160) || null,
    capturedAt: at.capturedAt || post.publishedAt || post.createdAt || post.created_at || null,
    featured: coerceBool(at.featured),
    pinned: coerceBool(at.pinned),
    sortIndex: coerceFinite(at.sortIndex),
    // IDs ONLY — never resolved to a URL here (see file header).
    resourceIds,
    resourceCount: resourceIds.length,
    coverResourceId: at.coverResourceId ? String(at.coverResourceId) : null,
    visibility: String(post.visibility || "public").toLowerCase(),
    // cover/media come from post media fields only.
    coverUrl: mediaUrls[0] || "",
    mediaUrls,
    caption,
    kind: entryKind(sourceType, mediaUrls),
    gridRef: "",            // assigned by normalizeAtlasEntries (needs collection context)
    author: pickAuthor(post),
    rawPost: post,
  };
}

function deriveLabel(key) {
  const s = String(key || "").replace(/[-_]+/g, " ").trim();
  if (!s) return DEFAULT_SECTION_LABEL;
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

// Normalize a feed list into atlas entries, assigning each a cartographic grid
// reference (BAND·N) from its section's first-seen band letter and its index
// within that section. `uncategorized` uses the "—" band.
export function normalizeAtlasEntries(posts) {
  if (!Array.isArray(posts)) return [];
  const entries = posts.map(normalizeAtlasEntry).filter((e) => e && e.id);

  const bandBySection = new Map();
  let bandCursor = 0;
  const perSectionCount = new Map();

  for (const e of entries) {
    if (e.sectionKey === DEFAULT_SECTION_KEY) {
      const n = (perSectionCount.get(DEFAULT_SECTION_KEY) || 0) + 1;
      perSectionCount.set(DEFAULT_SECTION_KEY, n);
      e.gridRef = `—·${n}`;
      continue;
    }
    if (!bandBySection.has(e.sectionKey)) {
      bandBySection.set(e.sectionKey, BAND_LETTERS[bandCursor % BAND_LETTERS.length]);
      bandCursor += 1;
    }
    const band = bandBySection.get(e.sectionKey);
    const n = (perSectionCount.get(e.sectionKey) || 0) + 1;
    perSectionCount.set(e.sectionKey, n);
    e.gridRef = `${band}·${n}`;
    e.band = band;
  }
  return entries;
}

// Build the SECTION MAP regions (an atlas legend, not filter chips). Combines
// sections discovered from real entries with the recipe's compiled section
// presets (so an owner sees their planned regions even before filing an entry).
// Returns [{ key, label, band, count, color, glyph }] with a leading "all"
// region. Presets with zero entries are included (owner-visible planning).
export function buildRegions(entries, sectionPresets = []) {
  const list = Array.isArray(entries) ? entries : [];
  const order = [];
  const meta = new Map();

  const ensure = (key, label) => {
    if (!key) return;
    if (!meta.has(key)) {
      meta.set(key, { key, label: label || deriveLabel(key), count: 0 });
      order.push(key);
    } else if (label && meta.get(key).label === deriveLabel(key)) {
      meta.get(key).label = label;
    }
  };

  // presets first so they lead the legend in the owner's planned order
  for (const preset of Array.isArray(sectionPresets) ? sectionPresets : []) {
    const label = String(preset || "").trim();
    if (!label) continue;
    ensure(slugifySection(label) || label, label);
  }
  for (const e of list) {
    if (e.sectionKey === DEFAULT_SECTION_KEY) { ensure(DEFAULT_SECTION_KEY, DEFAULT_SECTION_LABEL); continue; }
    ensure(e.sectionKey, e.sectionLabel);
  }
  for (const e of list) {
    const key = e.sectionKey || DEFAULT_SECTION_KEY;
    if (meta.has(key)) meta.get(key).count += 1;
  }

  const regions = order.map((key, i) => ({
    key,
    label: meta.get(key).label,
    band: key === DEFAULT_SECTION_KEY ? "—" : BAND_LETTERS[i % BAND_LETTERS.length],
    count: meta.get(key).count,
    color: ATLAS_REGION_COLORS[i % ATLAS_REGION_COLORS.length],
    glyph: REGION_GLYPHS[i % REGION_GLYPHS.length],
  }));

  return [
    { key: "all", label: "Whole Atlas", band: "—", count: list.length, color: ATLAS_ALL_COLOR, glyph: "compass" },
    ...regions,
  ];
}

export function regionColor(regions, sectionKey) {
  const r = (regions || []).find((x) => x.key === sectionKey);
  return r ? r.color : ATLAS_REGION_COLORS[0];
}

function capturedTime(e) {
  const t = e?.capturedAt ? new Date(e.capturedAt).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
}
function sortValue(e) {
  return Number.isFinite(e?.sortIndex) ? e.sortIndex : Number.POSITIVE_INFINITY;
}

// Canonical atlas ordering: featured first, then ascending sortIndex
// (owner-curated), then newest capturedAt. Stable + pure.
export function sortEntries(entries) {
  return [...(entries || [])].sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const av = sortValue(a);
    const bv = sortValue(b);
    if (av !== bv) return av - bv;
    return capturedTime(b) - capturedTime(a);
  });
}

// The single keystone entry: prefer an owner-featured one, else the first entry in
// atlas order. `featured` means owner-selected, never "trending".
export function pickKeystone(entries) {
  const sorted = sortEntries(entries);
  return sorted.find((e) => e.featured) || sorted[0] || null;
}

export function pinnedEntries(entries) {
  return sortEntries((entries || []).filter((e) => e.pinned));
}

// Entries within a region (section). "all"/empty returns everything, in order.
export function entriesInRegion(entries, sectionKey) {
  const sorted = sortEntries(entries);
  if (!sectionKey || sectionKey === "all") return sorted;
  return sorted.filter((e) => e.sectionKey === sectionKey);
}

// Apply the sub-filter (All / Pinned / Featured) and an optional tag on top of a
// region selection.
export function filterEntries(entries, { region = "all", sub = "All", tag = null } = {}) {
  let list = entriesInRegion(entries, region);
  if (sub === "Pinned") list = list.filter((e) => e.pinned);
  if (sub === "Featured") list = list.filter((e) => e.featured);
  if (tag) {
    const t = String(tag).toLowerCase();
    list = list.filter((e) => (e.tags || []).some((x) => x.toLowerCase() === t));
  }
  return list;
}

// Distinct tags across a set of entries, with counts, most-used first.
export function collectTags(entries) {
  const counts = new Map();
  for (const e of entries || []) {
    for (const t of e.tags || []) {
      const key = t.toLowerCase();
      if (!counts.has(key)) counts.set(key, { tag: t, count: 0 });
      counts.get(key).count += 1;
    }
  }
  return [...counts.values()].sort((a, b) => (b.count - a.count) || a.tag.localeCompare(b.tag));
}

// Related entries for the ledger: other entries in the same region, most recent
// first, excluding the entry itself.
export function relatedEntries(entries, entry, limit = 4) {
  if (!entry) return [];
  return sortEntries(entries)
    .filter((e) => e.id !== entry.id && e.sectionKey === entry.sectionKey)
    .slice(0, limit);
}

export function formatCaptured(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
