// Reader recipe (editorial_journal.reader) — backend metadata data contract.
//
// Phase 1 (backend/data contract) of the Reader recipe build. This module is
// the single home for Reader-specific metadata logic so that the post
// create/update paths, the feed item/list projections, and the share payload
// builder all agree on one shape and one set of rules.
//
// Design rules:
//   * NO database access in this module. The only DB-touching helper
//     (`resolveReaderResourceIds`) takes the listing function as an injected
//     dependency so the module stays fully unit-testable without a DB and the
//     live proof can inject the real model.
//   * Reader metadata lives under `metadata.reader` on existing rora_posts /
//     Feed V2 rows. No new table, no new scope. See docs/blueprint.md §3.
//   * Reader works are text-first archive entries:
//       contentFamily = text_only, layoutFamily = column, focusMode = reader.
//   * Same-verse validation prevents cross-verse resource attachment; it is
//     NOT viewer access control — Resource Core still gates signed file access.
//
// Source contract: docs/blueprint.md §3, §9; phase brief docs/parking3.md.

export const READER_KIND = "work";
export const READER_RECIPE_KEY = "reader";
export const READER_ARCHETYPE_KEY = "editorial_journal";

// Reasonable, non-taxonomy caps. These bound abuse / accidental bloat; they do
// not attempt to model a publishing system. Mode B keeps the full paper/PDF in
// Resource Core, so the post-side fields stay short.
const MAX_TITLE = 200;
const MAX_EXCERPT = 1200;
const MAX_TOPIC = 80;
const MAX_TOPIC_KEY = 80;
const MAX_SOURCE_LABEL = 120;
const MAX_RESOURCE_IDS = 50;

// The only keys Reader metadata is allowed to carry. Anything else a client
// sends under meta.reader is dropped (never persisted).
export const READER_FIELD_KEYS = Object.freeze([
  "kind",
  "title",
  "excerpt",
  "topic",
  "topicKey",
  "featured",
  "archivedAt",
  "publishedAt",
  "resourceIds",
  "coverResourceId",
  "sourceLabel",
  "discussionEnabled",
]);

function isPlainObject(v) {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function trimStr(v) {
  return typeof v === "string" ? v.trim() : "";
}

function clamp(s, max) {
  return s.length > max ? s.slice(0, max) : s;
}

function toBool(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes";
  }
  return !!v;
}

/** Slug-safe topic key: lowercase, ascii, hyphen-separated, bounded. */
export function slugifyTopicKey(input) {
  const s = trimStr(input).toLowerCase();
  if (!s) return "";
  const slug = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return clamp(slug, MAX_TOPIC_KEY);
}

function normalizeResourceIds(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const r of raw) {
    if (r == null) continue;
    const s = String(r).trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_RESOURCE_IDS) break;
  }
  return out;
}

function normalizeIsoDate(value, fallback) {
  if (value == null || value === "") return fallback ?? null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback ?? null;
  return d.toISOString();
}

/**
 * Normalize a raw `meta.reader` payload into a safe, persistable
 * `metadata.reader` object. When `ctx.existingReader` is supplied (update
 * path), unspecified fields are merged from the existing value so a partial
 * update never drops previously-saved fields — this is the merge contract.
 *
 * Clear semantics: a field is cleared by sending it explicitly with an empty
 * value (e.g. `excerpt: ""`, `resourceIds: []`). A field that is simply absent
 * is preserved from `existingReader`.
 *
 * resourceIds / coverResourceId are normalized for shape only here; same-verse
 * ownership is validated separately by `resolveReaderResourceIds`.
 *
 * @param {object} raw - client-supplied reader object
 * @param {object} ctx - { mode: "create"|"update", existingReader, nowIso }
 * @returns {{ reader: object, errors: string[] }}
 */
export function normalizeReaderMetadata(raw, ctx = {}) {
  const errors = [];
  const mode = ctx.mode === "update" ? "update" : "create";
  const nowIso = ctx.nowIso || new Date().toISOString();
  const input = isPlainObject(raw) ? raw : {};
  const existing = isPlainObject(ctx.existingReader) ? ctx.existingReader : null;
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

  const reader = { kind: READER_KIND };

  // title — required for a Reader work. On update it may be inherited.
  let title = trimStr(input.title);
  if (!title && existing) title = trimStr(existing.title);
  reader.title = clamp(title, MAX_TITLE);
  if (!reader.title) errors.push("reader.title is required");

  // excerpt — optional. Empty string clears it.
  if (has("excerpt")) reader.excerpt = clamp(trimStr(input.excerpt), MAX_EXCERPT);
  else if (existing && existing.excerpt != null) reader.excerpt = clamp(trimStr(existing.excerpt), MAX_EXCERPT);
  else reader.excerpt = "";

  // topic + derived topicKey
  let topic;
  if (has("topic")) topic = clamp(trimStr(input.topic), MAX_TOPIC);
  else if (existing) topic = clamp(trimStr(existing.topic), MAX_TOPIC);
  else topic = "";
  reader.topic = topic;

  let topicKey = "";
  if (has("topicKey")) topicKey = slugifyTopicKey(input.topicKey);
  if (!topicKey) topicKey = slugifyTopicKey(topic);
  if (!topicKey && existing && existing.topicKey) topicKey = slugifyTopicKey(existing.topicKey);
  reader.topicKey = topicKey;

  // featured — boolean, default false
  if (has("featured")) reader.featured = toBool(input.featured);
  else if (existing) reader.featured = toBool(existing.featured);
  else reader.featured = false;

  // Discussion is an explicit publication-time choice. It is immutable in
  // Reader v1: update normalization always preserves the stored value and
  // never accepts an edit-time toggle.
  if (mode === "create") reader.discussionEnabled = has("discussionEnabled") && toBool(input.discussionEnabled);
  else reader.discussionEnabled = existing?.discussionEnabled === true;

  // archivedAt is a server-owned soft-lifecycle coordinate. Clients cannot
  // create or change it through the generic metadata normalizer, but update
  // normalization must preserve an existing value byte-for-byte. The typed
  // Reader lifecycle RPC is the only writer for this field.
  if (mode === "update" && existing && existing.archivedAt) {
    reader.archivedAt = normalizeIsoDate(existing.archivedAt, null);
  }

  // publishedAt — ISO. Defaults to now on create; preserved on update.
  if (has("publishedAt")) {
    reader.publishedAt = normalizeIsoDate(input.publishedAt, existing?.publishedAt || nowIso);
  } else if (existing && existing.publishedAt) {
    reader.publishedAt = normalizeIsoDate(existing.publishedAt, nowIso);
  } else {
    reader.publishedAt = mode === "create" ? nowIso : (existing?.publishedAt || nowIso);
  }

  // resourceIds — unique string array (shape only; ownership validated later)
  if (has("resourceIds")) reader.resourceIds = normalizeResourceIds(input.resourceIds);
  else if (existing && Array.isArray(existing.resourceIds)) reader.resourceIds = normalizeResourceIds(existing.resourceIds);
  else reader.resourceIds = [];

  // coverResourceId — optional string
  if (has("coverResourceId")) {
    reader.coverResourceId = trimStr(input.coverResourceId) || null;
  } else if (existing && existing.coverResourceId) {
    reader.coverResourceId = String(existing.coverResourceId);
  } else {
    reader.coverResourceId = null;
  }

  // sourceLabel — optional string
  if (has("sourceLabel")) {
    reader.sourceLabel = clamp(trimStr(input.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else if (existing && existing.sourceLabel) {
    reader.sourceLabel = clamp(trimStr(existing.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else {
    reader.sourceLabel = null;
  }

  return { reader, errors };
}

/**
 * Thin merge wrapper: merge an incoming raw reader payload onto an existing
 * reader object. Equivalent to the update path of normalizeReaderMetadata.
 */
export function mergeReaderMetadata(existingReader, incomingRaw, ctx = {}) {
  return normalizeReaderMetadata(incomingRaw, {
    ...ctx,
    mode: "update",
    existingReader,
  });
}

/**
 * Same-verse validation for per-work resourceIds / coverResourceId.
 *
 * Confirms each referenced resource exists, belongs to `verseId`, and is
 * active + moderation-clean (not removed/deleted). Visibility is NOT filtered
 * here: a private/member-only resource still belongs to the verse and may be
 * attached — Resource Core enforces who can actually open it. This prevents
 * cross-verse attachment without leaking access.
 *
 * @param {{verseId:(number|string), resourceIds?:string[], coverResourceId?:(string|null)}} input
 * @param {{ listResourcesForVerse: Function }} deps - injected model fn
 * @returns {Promise<{resourceIds:string[], coverResourceId:(string|null), droppedResourceIds:string[], coverDropped:boolean}>}
 */
export async function resolveReaderResourceIds(input = {}, deps = {}) {
  const ids = normalizeResourceIds(input.resourceIds);
  const cover = input.coverResourceId ? String(input.coverResourceId).trim() : null;

  const lookup = new Set(ids);
  if (cover) lookup.add(cover);
  const all = [...lookup];

  if (all.length === 0) {
    return { resourceIds: [], coverResourceId: null, droppedResourceIds: [], coverDropped: false };
  }

  const listFn = deps.listResourcesForVerse;
  if (typeof listFn !== "function") {
    throw new Error("resolveReaderResourceIds requires deps.listResourcesForVerse");
  }

  // Fail CLOSED on a bad batch. A malformed id (e.g. not a valid uuid for the
  // verse_resources.id column) makes the IN-list query reject the whole batch;
  // rather than 500 the post create or risk a silent cross-verse attach, we
  // treat the entire batch as unverifiable → everything is dropped.
  let rows;
  try {
    rows = await listFn({
      verseId: input.verseId,
      resourceIds: all,
      includeRemoved: false,
      limit: Math.min(Math.max(all.length, 50), 100),
    });
  } catch {
    return {
      resourceIds: [],
      coverResourceId: null,
      droppedResourceIds: ids,
      coverDropped: !!cover,
    };
  }
  const validSet = new Set((rows || []).map((r) => String(r.id)));

  const resourceIds = ids.filter((id) => validSet.has(id));
  const droppedResourceIds = ids.filter((id) => !validSet.has(id));
  const coverValid = cover && validSet.has(cover) ? cover : null;

  return {
    resourceIds,
    coverResourceId: coverValid,
    droppedResourceIds,
    coverDropped: !!cover && !coverValid,
  };
}

/** True when a compiled manifest declares the Reader recipe. Server-side guard. */
export function isReaderManifest(manifest) {
  if (!isPlainObject(manifest)) return false;
  const recipeKey = manifest.recipe && manifest.recipe.key;
  return String(recipeKey || "") === READER_RECIPE_KEY;
}

/** True when a verse_recipe_instances row is the Reader recipe. */
export function isReaderRecipeInstance(instance) {
  if (!isPlainObject(instance)) return false;
  return (
    String(instance.recipe_key || "") === READER_RECIPE_KEY &&
    String(instance.archetype_key || "") === READER_ARCHETYPE_KEY
  );
}

/**
 * Safe Reader projection for the feed item / list response. Returns only
 * metadata + resource ids — never file URLs or resource contents. The frontend
 * fetches referenced resources through Resource Core, which gates access.
 * Returns null when the post is not a Reader work.
 */
export function projectReaderMetadata(metadata) {
  const reader = isPlainObject(metadata) ? metadata.reader : null;
  if (!isPlainObject(reader)) return null;
  if (String(reader.kind || "") !== READER_KIND) return null;
  return {
    kind: READER_KIND,
    title: trimStr(reader.title) || null,
    excerpt: trimStr(reader.excerpt) || null,
    topic: trimStr(reader.topic) || null,
    topicKey: trimStr(reader.topicKey) || null,
    featured: toBool(reader.featured),
    // Persisted Reader v1 works carry a real boolean here. Historical absence
    // and malformed values fail closed instead of becoming truthy authority.
    discussionEnabled: reader.discussionEnabled === true,
    archivedAt: reader.archivedAt || null,
    publishedAt: reader.publishedAt || null,
    resourceIds: Array.isArray(reader.resourceIds) ? reader.resourceIds.map(String) : [],
    coverResourceId: reader.coverResourceId ? String(reader.coverResourceId) : null,
    sourceLabel: trimStr(reader.sourceLabel) || null,
  };
}

/**
 * Reader-aware share fields. Returns `{ title, excerpt }` when the post is a
 * Reader work with a title, else null so the caller keeps its existing
 * non-Reader fallback. Destination/visibility rules are unchanged elsewhere.
 */
export function buildReaderShareFields(metadata) {
  const reader = isPlainObject(metadata) ? metadata.reader : null;
  if (!isPlainObject(reader)) return null;
  if (String(reader.kind || "") !== READER_KIND) return null;
  const title = trimStr(reader.title);
  if (!title) return null;
  const excerpt = trimStr(reader.excerpt);
  return { title, excerpt: excerpt || null };
}

/** The forced Feed V2 semantic fields for a Reader work. */
export const READER_FEED_V2 = Object.freeze({
  contentFamily: "text_only",
  layoutFamily: "column",
  focusMode: "reader",
});
