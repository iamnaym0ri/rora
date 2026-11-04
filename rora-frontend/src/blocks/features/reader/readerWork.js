// READER — frontend work data adapter (editorial_journal.reader, Phase 3).
//
// Normalizes a Feed V2 post into a Reader "work" card without mutating backend
// data. Reader works are `rora_posts` rows with Reader fields under
// `metadata.reader`; the feed item/list endpoints expose a sanitized top-level
// `reader` projection (verseService.js: projectReaderMetadata) PLUS the raw
// `metadata`. This adapter prefers the projection, falls back to raw metadata,
// then to generic post fields — so it works for both Reader works and any
// stray non-Reader post that slips into the archive feed.
//
// Pure module (no React / no DOM) so it can be unit-tested under plain node.

const TITLE_MAX = 200;
const EXCERPT_MAX = 1200;
const UNFILED = "Unfiled";

export function slugifyTopic(value) {
  const s = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return s || "unfiled";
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

function excerptFromText(text, max = 240) {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

function readerSlice(post) {
  // The feed projection puts a sanitized object at post.reader; the raw
  // metadata lives at post.metadata.reader. Prefer the projection.
  if (post && typeof post.reader === "object" && post.reader) return post.reader;
  const md = post && typeof post.metadata === "object" ? post.metadata : null;
  if (md && typeof md.reader === "object" && md.reader) return md.reader;
  return null;
}

function pickAuthor(post) {
  const a = post?.author || {};
  const name = String(
    a.displayName || a.name || a.username || post?.authorName || ""
  ).trim();
  const avatar = a.pfp || a.avatar || a.avatarUrl || a.image || null;
  return { name: name || "Curator", avatar, subaccountId: a.subaccountId == null ? null : String(a.subaccountId), raw: a };
}

function bodyText(post) {
  return String(
    post?.text ||
    post?.content ||
    post?.body ||
    // Feed V2 / self-verse pool RPC + get_verse_post return the body-lite under
    // `text_content` (snake_case). Without this the Reader View showed no body
    // and fell back to repeating the abstract.
    post?.text_content ||
    post?.textContent ||
    post?.caption ||
    post?.caption_raw ||
    post?.captionRaw ||
    ""
  ).trim();
}

// Normalize one feed post into a Reader work card. Never throws; returns a
// stable shape even for a sparse post.
export function normalizeWork(post) {
  if (!post || typeof post !== "object") return null;
  const reader = readerSlice(post) || {};
  const text = bodyText(post);

  const title =
    asString(reader.title, TITLE_MAX) ||
    asString(post.title, TITLE_MAX) ||
    firstLine(text) ||
    "Untitled work";

  const excerpt =
    asString(reader.excerpt, EXCERPT_MAX) ||
    excerptFromText(text);

  const hashtags = Array.isArray(post.hashtags)
    ? post.hashtags.map((h) => String(h || "").trim()).filter(Boolean)
    : [];

  const topic =
    asString(reader.topic, 80) ||
    (hashtags[0] ? hashtags[0] : "") ||
    UNFILED;
  const topicKey = asString(reader.topicKey, 80) || slugifyTopic(topic);

  const publishedAt =
    reader.publishedAt ||
    post.createdAt ||
    post.created_at ||
    null;

  const resourceIds = Array.isArray(reader.resourceIds)
    ? reader.resourceIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  return {
    id: String(post.id ?? post.postId ?? ""),
    title,
    excerpt,
    topic,
    topicKey,
    featured: Boolean(reader.featured),
    discussionEnabled: reader.discussionEnabled === true,
    archivedAt: reader.archivedAt || null,
    publishedAt,
    resourceIds,
    coverResourceId: reader.coverResourceId ? String(reader.coverResourceId) : null,
    sourceLabel: asString(reader.sourceLabel, 120) || "",
    body: text,
    author: pickAuthor(post),
    capabilities: { canShare: post.capabilities?.canShare === true },
    share: post.share || null,
    visibility: String(post.visibility || "public"),
    updatedAt: post.updatedAt || post.updated_at || null,
    saved: post.saved === true,
    presence: post.presence && typeof post.presence === "object" ? post.presence : { total: 0, members: [] },
    discussion: post.discussion && typeof post.discussion === "object"
      ? post.discussion
      : { enabled: reader.discussionEnabled === true, total: 0, preview: [] },
    hashtags,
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

// Newest first.
export function sortByPublished(works) {
  return [...(works || [])].sort((a, b) => {
    if (Boolean(a?.featured) !== Boolean(b?.featured)) return a?.featured ? -1 : 1;
    return publishedTime(b) - publishedTime(a);
  });
}

export function latestWork(works) {
  const sorted = sortByPublished(works);
  return sorted[0] || null;
}

export function featuredWorks(works) {
  return sortByPublished((works || []).filter((w) => w.featured));
}

// Build topic facets from starter presets + topics discovered in works, with
// per-topic counts. Presets always appear (even at count 0) so the archive
// feels organized from day one; discovered topics not in the presets are
// appended. Returns [{ topic, topicKey, count }].
export function buildTopicFacets(works, presets = []) {
  const counts = new Map();
  const labels = new Map();
  for (const w of works || []) {
    const key = w.topicKey || slugifyTopic(w.topic);
    counts.set(key, (counts.get(key) || 0) + 1);
    if (!labels.has(key)) labels.set(key, w.topic || UNFILED);
  }
  const facets = [];
  const seen = new Set();
  for (const preset of presets || []) {
    const label = String(preset || "").trim();
    if (!label) continue;
    const key = slugifyTopic(label);
    if (seen.has(key)) continue;
    seen.add(key);
    facets.push({ topic: label, topicKey: key, count: counts.get(key) || 0 });
  }
  for (const [key, count] of counts.entries()) {
    if (seen.has(key)) continue;
    seen.add(key);
    facets.push({ topic: labels.get(key) || UNFILED, topicKey: key, count });
  }
  return facets;
}

// Filter works by topicKey; `all` (or null) returns everything.
export function worksForTopic(works, topicKey) {
  if (!topicKey || topicKey === "all") return works || [];
  return (works || []).filter((w) => (w.topicKey || slugifyTopic(w.topic)) === topicKey);
}

export function formatWorkDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// Reading-time estimate from the body-lite + excerpt (Mode B works are short;
// this stays an honest "~N min" rather than implying a full longform body).
export function readingMinutes(work) {
  const words = `${work?.excerpt || ""} ${work?.body || ""}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
