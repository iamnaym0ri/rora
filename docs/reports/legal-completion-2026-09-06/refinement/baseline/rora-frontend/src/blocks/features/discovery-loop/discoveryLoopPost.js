// DISCOVERY LOOP — frontend media-post adapter (media_social.discovery_loop,
// Phase 3).
//
// Normalizes a Feed V2 post into a "signal" — a media-first loop post with a
// caption, prompt/drop label, tags, provenance (source type/label/url/credit)
// and attached Resource Core material ids. It mirrors the discipline of the
// Collection Atlas (collection-atlas/collectionAtlasEntry.js), Reader
// (reader/readerWork.js) and Showcase (showcase/showcaseWork.js) adapters.
//
// The feed item/list endpoints expose a sanitized top-level `discoveryLoop`
// projection (verseService.js: projectDiscoveryLoopMetadata) PLUS the raw
// `metadata`. Precedence — exactly the parking3 §"Adapter Contract" read order:
//   1. post.discoveryLoop            (Phase 1 projection — trusted, sanitized)
//   2. post.metadata?.discoveryLoop  (raw metadata fallback)
//   3. generic post fields           (degraded fallback only — a stray non-loop
//                                      post never crashes the mosaic)
//
// SAFETY: `resourceIds` and `coverResourceId` are carried as IDS ONLY — they are
// NEVER resolved into URLs here. Cover/media URLs come exclusively from the
// post's own media fields, so a private resource can never leak through the
// adapter. The adapter also never reads/derives a ranking score, vector, viewer
// profile or "reason" from anything the backend did not send: the only ordering
// it does is transparent, count-based, UI-side lane sorting (see LANES below).
//
// LANES (parking3 §"Lane Behavior"): transparent, non-personalized ordering over
// what is already visible on each post — owner featured/pinned, freshness,
// prompt/drop presence, and VISIBLE community counters (likes/comments/saves/
// shares/views). No "For You", no taste profile, no signal/vector endpoint.
//
// Pure module (no React / no DOM) so it can be unit-tested under plain node
// (backend-logic/tests/discoveryLoopFrontendSourceContract.mjs).

const TITLE_MAX = 160;
const CAPTION_MAX = 1200;

// The seven media types the metadata contract allows
// (discoveryLoopMetadata.js DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES). Anything else
// normalizes to "other".
export const DL_MEDIA_TYPES = Object.freeze([
  "image", "video", "gif", "text_image", "link", "mixed", "other",
]);
const MEDIA_TYPE_SET = new Set(DL_MEDIA_TYPES);
const DEFAULT_MEDIA_TYPE = "other";

// The six source types the metadata contract allows
// (DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES). `original` is the default.
export const DL_SOURCE_TYPES = Object.freeze([
  "original", "link", "resource", "remix", "reference", "other",
]);
const SOURCE_TYPE_SET = new Set(DL_SOURCE_TYPES);
const DEFAULT_SOURCE_TYPE = "original";

// Presentation metadata per media type — icon token (mapped to a lucide icon in
// the components) + short human label for the media-type badge.
export const DL_MEDIA_META = Object.freeze({
  image:      { icon: "image",  label: "IMAGE" },
  video:      { icon: "video",  label: "VIDEO" },
  gif:        { icon: "film",   label: "GIF" },
  text_image: { icon: "type",   label: "TEXT" },
  link:       { icon: "link",   label: "LINK" },
  mixed:      { icon: "layers", label: "MIXED" },
  other:      { icon: "sparkle", label: "MEDIA" },
});

// Presentation metadata per source type.
export const DL_SOURCE_META = Object.freeze({
  original:  { icon: "sparkle", label: "Original" },
  link:      { icon: "link",    label: "Link" },
  resource:  { icon: "folder",  label: "Resource" },
  remix:     { icon: "shuffle", label: "Remix" },
  reference: { icon: "quote",   label: "Reference" },
  other:     { icon: "file",    label: "Source" },
});

function isPlainObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function asString(value, max) {
  const s = String(value ?? "").trim();
  return max ? s.slice(0, max) : s;
}

export function slugifyKey(value) {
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

function coerceCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function normalizeMediaType(value) {
  const v = asString(value).toLowerCase();
  return MEDIA_TYPE_SET.has(v) ? v : DEFAULT_MEDIA_TYPE;
}

export function normalizeSourceType(value) {
  const v = asString(value).toLowerCase();
  return SOURCE_TYPE_SET.has(v) ? v : DEFAULT_SOURCE_TYPE;
}

function normalizeTags(raw, cap = 16) {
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
    if (out.length >= cap) break;
  }
  return out;
}

// The projection lives at post.discoveryLoop; the raw metadata at
// post.metadata.discoveryLoop. Prefer the sanitized projection.
function loopSlice(post) {
  if (isPlainObject(post?.discoveryLoop)) return post.discoveryLoop;
  const md = isPlainObject(post?.metadata) ? post.metadata : null;
  if (md && isPlainObject(md.discoveryLoop)) return md.discoveryLoop;
  return null;
}

// Collect display media URLs from the post/media fields ONLY. Never touches
// resource ids (parking3 signed-URL safety). Mirrors the generic feed's media
// extraction so an ordinary image post still renders as a media well.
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
  const name = String(
    a.displayName || a.name || a.username || post?.displayName || post?.authorName || ""
  ).trim();
  const handle = String(a.handle || a.username || post?.displayHandle || "").trim();
  const avatar = a.pfp || a.avatar || a.avatarUrl || a.image || null;
  return { name: name || "Loop member", handle: handle || "", avatar, raw: a };
}

function captionText(post) {
  return String(
    post?.text || post?.content || post?.text_content || post?.textContent ||
    post?.caption || post?.caption_raw || post?.captionRaw || ""
  ).trim();
}

// Visible community counters ONLY. Every value is read defensively (camel +
// snake) and clamped ≥0. No private/internal signal profile is ever read.
export function readCounts(post) {
  return {
    likes: coerceCount(post?.likeCount ?? post?.like_count ?? post?.likes),
    comments: coerceCount(post?.commentCount ?? post?.comment_count ?? post?.comments),
    saves: coerceCount(post?.saveCount ?? post?.save_count ?? post?.saves),
    shares: coerceCount(post?.shareCount ?? post?.share_count ?? post?.shares),
    views: coerceCount(post?.viewCount ?? post?.view_count ?? post?.views),
  };
}

// Transparent signal score from VISIBLE counters only (parking3 suggested
// weighting). Engagement, not personalization. Pure + deterministic.
export function signalScore(counts) {
  const c = counts || {};
  const likes = coerceCount(c.likes);
  const comments = coerceCount(c.comments);
  const saves = coerceCount(c.saves);
  const shares = coerceCount(c.shares);
  const views = coerceCount(c.views);
  return likes + comments * 2 + saves * 2 + shares * 3 + Math.log(views + 1);
}

// Normalize one feed post into a discovery-loop signal. Never throws; returns a
// stable shape even for a sparse post. A text-only post (no media) is valid — it
// renders a `.textfirst` well.
export function normalizeSignal(post) {
  if (!isPlainObject(post)) return null;
  const dl = loopSlice(post) || {};
  const hasProjection = !!loopSlice(post);
  const caption = captionText(post);

  const mediaUrls = collectMediaUrls(post);
  const title =
    asString(dl.title, TITLE_MAX) ||
    asString(post.title, TITLE_MAX) ||
    "";

  // caption precedence: metadata caption override → post caption text.
  const captionOut = asString(dl.caption, CAPTION_MAX) || asString(caption, CAPTION_MAX);

  const promptLabel = asString(dl.promptLabel, 120) || null;
  const promptKey = slugifyKey(dl.promptKey) || (promptLabel ? slugifyKey(promptLabel) : "") || null;
  const dropLabel = asString(dl.dropLabel, 120) || null;
  const dropKey = slugifyKey(dl.dropKey) || (dropLabel ? slugifyKey(dropLabel) : "") || null;

  const resourceIds = Array.isArray(dl.resourceIds)
    ? dl.resourceIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  // mediaType: prefer the server-derived projection value; else derive a safe
  // display facet from the media we actually have (never a video claim without
  // media, purely a display facet).
  const mediaType = hasProjection && dl.mediaType
    ? normalizeMediaType(dl.mediaType)
    : deriveMediaType(dl.mediaType, mediaUrls, captionOut, asString(dl.sourceUrl, 2000));

  const counts = readCounts(post);

  return {
    id: String(post.id ?? post.postId ?? ""),
    postId: String(post.id ?? post.postId ?? ""),
    title,
    caption: captionOut,
    mediaType,
    // cover/media come from post media fields only — never a resource id.
    coverUrl: mediaUrls[0] || "",
    mediaUrls,
    hasMedia: mediaUrls.length > 0,
    promptKey,
    promptLabel,
    dropKey,
    dropLabel,
    tags: normalizeTags(dl.tags, 16),
    moodTags: normalizeTags(dl.moodTags, 8),
    interestTags: normalizeTags(dl.interestTags, 16),
    sourceType: normalizeSourceType(dl.sourceType),
    sourceLabel: asString(dl.sourceLabel, 160) || null,
    sourceUrl: asString(dl.sourceUrl, 2000) || null,
    credit: asString(dl.credit, 200) || null,
    featured: coerceBool(dl.featured),
    pinned: coerceBool(dl.pinned),
    sortIndex: coerceFinite(dl.sortIndex),
    // IDs ONLY — never resolved to a URL here (see file header).
    resourceIds,
    resourceCount: resourceIds.length,
    coverResourceId: dl.coverResourceId ? String(dl.coverResourceId) : null,
    capturedAt: dl.capturedAt || post.publishedAt || post.published_at || post.createdAt || post.created_at || null,
    createdAt: post.createdAt || post.created_at || post.publishedAt || post.published_at || null,
    updatedAt: dl.updatedAt || post.updatedAt || post.updated_at || null,
    visibility: String(post.visibility || "public").toLowerCase(),
    author: pickAuthor(post),
    counts,
    signalScore: signalScore(counts),
    // The "kind" that drives well rendering: a media well vs a text-first card.
    kind: mediaUrls.length ? "media" : "textfirst",
    rawPost: post,
  };
}

// Derive a safe display media facet when the projection didn't carry one. Purely
// a facet — no video understanding is implied.
export function deriveMediaType(hint, mediaUrls, caption, sourceUrl) {
  const urls = Array.isArray(mediaUrls) ? mediaUrls : [];
  if (urls.length) {
    const h = asString(hint).toLowerCase();
    if (MEDIA_TYPE_SET.has(h) && h !== DEFAULT_MEDIA_TYPE) return h;
    if (urls.length > 1) return "mixed";
    if (/\.gif(\?|$)/i.test(urls[0])) return "gif";
    if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(urls[0])) return "video";
    return "image";
  }
  const h = asString(hint).toLowerCase();
  if (MEDIA_TYPE_SET.has(h) && h !== DEFAULT_MEDIA_TYPE) return h;
  if (asString(sourceUrl)) return "link";
  if (asString(caption)) return "text_image";
  return DEFAULT_MEDIA_TYPE;
}

// Normalize a feed list into signals, dropping anything that fails to yield an id.
export function normalizeSignals(posts) {
  if (!Array.isArray(posts)) return [];
  return posts.map(normalizeSignal).filter((s) => s && s.id);
}

// ── time helpers ────────────────────────────────────────────────────────────
function capturedTime(s) {
  const t = s?.capturedAt ? new Date(s.capturedAt).getTime() : NaN;
  if (Number.isFinite(t)) return t;
  const c = s?.createdAt ? new Date(s.createdAt).getTime() : NaN;
  return Number.isFinite(c) ? c : 0;
}

export function relativeAge(value) {
  const t = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(t)) return "";
  const mins = Math.floor((Date.now() - t) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo`;
  return `${Math.floor(months / 12)}y`;
}

export function formatCaptured(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// ── ordering primitives ─────────────────────────────────────────────────────
function sortValue(s) {
  return Number.isFinite(s?.sortIndex) ? s.sortIndex : Number.POSITIVE_INFINITY;
}
function byNewest(a, b) {
  return capturedTime(b) - capturedTime(a);
}

// Canonical loop ordering: pinned → featured → ascending sortIndex → newest.
// Owner curation first, then freshness. Stable + pure. Non-personalized.
export function sortSignals(signals) {
  return [...(signals || [])].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    const av = sortValue(a);
    const bv = sortValue(b);
    if (av !== bv) return av - bv;
    return byNewest(a, b);
  });
}

export const DL_LANES = Object.freeze([
  { key: "discover", label: "Discover" },
  { key: "featured", label: "Featured" },
  { key: "fresh", label: "Fresh" },
  { key: "prompt", label: "Prompt" },
  { key: "signals", label: "Signals" },
  { key: "tags", label: "Tags" },
]);

export function hasPrompt(s) {
  return !!(s && (s.promptKey || s.promptLabel || s.dropKey || s.dropLabel));
}

// ── LANES ───────────────────────────────────────────────────────────────────
// Every lane returns a NEW sorted array. Ordering is transparent and never reads
// a personalized/profile/vector field — only owner curation, freshness, visible
// counters, and prompt/tag presence.

// Discover: pinned/featured first, then visible signal strength, then fresh mix.
export function laneDiscover(signals) {
  const list = [...(signals || [])];
  return list.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    return byNewest(a, b);
  });
}

// Featured: featured OR pinned only. pinned → featured → sortIndex → newest.
export function laneFeatured(signals) {
  return sortSignals((signals || []).filter((s) => s.featured || s.pinned));
}

// Fresh: newest first.
export function laneFresh(signals) {
  return [...(signals || [])].sort(byNewest);
}

// Prompt: prompt/drop posts only, newest first.
export function lanePrompt(signals) {
  return (signals || []).filter(hasPrompt).sort(byNewest);
}

// Signals: ordered by the transparent visible-counter score, high → low.
export function laneSignals(signals) {
  return [...(signals || [])].sort((a, b) => {
    if (b.signalScore !== a.signalScore) return b.signalScore - a.signalScore;
    return byNewest(a, b);
  });
}

// Tags: filter by a selected tag (interestTags → tags → moodTags), match first
// then recency. With no tag selected, returns all in recency order.
export function laneTags(signals, tag) {
  const list = [...(signals || [])];
  if (!tag) return list.sort(byNewest);
  const t = String(tag).toLowerCase();
  return list
    .filter((s) => signalHasTag(s, t))
    .sort(byNewest);
}

export function signalHasTag(s, tagLower) {
  const t = String(tagLower || "").toLowerCase();
  const pool = [...(s.interestTags || []), ...(s.tags || []), ...(s.moodTags || [])];
  return pool.some((x) => String(x).toLowerCase() === t);
}

// Dispatch a lane by key. `tag` only used by the tags lane.
export function laneSignalsFor(signals, laneKey, tag = null) {
  switch (laneKey) {
    case "featured": return laneFeatured(signals);
    case "fresh": return laneFresh(signals);
    case "prompt": return lanePrompt(signals);
    case "signals": return laneSignals(signals);
    case "tags": return laneTags(signals, tag);
    case "discover":
    default: return laneDiscover(signals);
  }
}

// ── honest readouts ─────────────────────────────────────────────────────────
// A short, TRUE reason a post appears where it does. Never says "For You",
// "personalized", "because you liked…", or names a cluster/vector — it only
// restates visible facts (owner curation, freshness, prompt, visible signals,
// tag). parking3 §"Copy Rules".
export function readoutFor(signal, laneKey, tag = null) {
  if (!signal) return "";
  switch (laneKey) {
    case "featured":
      if (signal.pinned) return "Pinned by owner";
      return "Featured by owner";
    case "fresh": {
      const age = relativeAge(signal.capturedAt || signal.createdAt);
      return age ? `Fresh · ${age}` : "Fresh in this loop";
    }
    case "prompt":
      return signal.promptLabel || signal.dropLabel || "Prompt match";
    case "signals": {
      const n = totalVisibleSignals(signal.counts);
      return `${n} ${n === 1 ? "signal" : "signals"}`;
    }
    case "tags":
      return tag ? `Tagged #${tag}` : "Tagged";
    case "discover":
    default:
      if (signal.pinned) return "Pinned by owner";
      if (signal.featured) return "Featured by owner";
      if (totalVisibleSignals(signal.counts) > 0) return "Visible community signals";
      if (hasPrompt(signal)) return signal.promptLabel || signal.dropLabel || "In a prompt";
      return "Fresh in this loop";
  }
}

// Sum of the raw visible counters (for the "<n> signals" readout — an honest
// count of visible engagement, not a hidden score).
export function totalVisibleSignals(counts) {
  const c = counts || {};
  return coerceCount(c.likes) + coerceCount(c.comments) + coerceCount(c.saves)
    + coerceCount(c.shares) + coerceCount(c.views);
}

// ── cross-signal derivations (rail/tuner) ───────────────────────────────────

// Distinct tags across the loop (interest first, then general, then mood), with
// counts, most-used first. Powers the tag cloud + tags lane chips.
export function collectLoopTags(signals) {
  const counts = new Map();
  const bump = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return;
    const key = s.toLowerCase();
    if (!counts.has(key)) counts.set(key, { tag: s, count: 0 });
    counts.get(key).count += 1;
  };
  for (const s of signals || []) {
    for (const t of s.interestTags || []) bump(t);
    for (const t of s.tags || []) bump(t);
    for (const t of s.moodTags || []) bump(t);
  }
  return [...counts.values()].sort((a, b) => (b.count - a.count) || a.tag.localeCompare(b.tag));
}

// Distinct prompt/drop labels across the loop, newest-active first. Powers the
// prompt banner + prompt summary. No scheduler / first-class prompt object — it
// is purely derived from what visible posts declare.
export function collectPrompts(signals) {
  const map = new Map();
  for (const s of signals || []) {
    const label = s.promptLabel || s.dropLabel;
    const key = s.promptKey || s.dropKey || slugifyKey(label);
    if (!label || !key) continue;
    const t = capturedTime(s);
    const kind = s.dropLabel && !s.promptLabel ? "drop" : "prompt";
    if (!map.has(key)) map.set(key, { key, label, kind, count: 0, latest: 0 });
    const row = map.get(key);
    row.count += 1;
    if (t > row.latest) row.latest = t;
  }
  return [...map.values()].sort((a, b) => (b.latest - a.latest) || (b.count - a.count));
}

// The single most-recent active prompt/drop (for the prompt banner). Null if the
// loop has no prompt posts.
export function activePrompt(signals) {
  return collectPrompts(signals)[0] || null;
}

// Related signals for the detail view: other posts sharing a tag or the same
// prompt, most recent first, excluding the signal itself.
export function relatedSignals(signals, signal, limit = 6) {
  if (!signal) return [];
  const tags = new Set([...(signal.interestTags || []), ...(signal.tags || []), ...(signal.moodTags || [])].map((t) => String(t).toLowerCase()));
  const promptKey = signal.promptKey || signal.dropKey || "";
  return [...(signals || [])]
    .filter((s) => s.id !== signal.id)
    .filter((s) => {
      if (promptKey && (s.promptKey === promptKey || s.dropKey === promptKey)) return true;
      const pool = [...(s.interestTags || []), ...(s.tags || []), ...(s.moodTags || [])];
      return pool.some((t) => tags.has(String(t).toLowerCase()));
    })
    .sort(byNewest)
    .slice(0, limit);
}
