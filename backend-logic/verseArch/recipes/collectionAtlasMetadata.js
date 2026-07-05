// Collection Atlas recipe (boards_collections.collection_atlas) — backend
// metadata data contract.
//
// Phase 1 (backend/data contract) of the Collection Atlas recipe build. This
// module is the single home for Collection-Atlas-specific metadata logic so
// that the post create/update paths, the feed item/list projections, and the
// share payload builder all agree on one shape and one set of rules.
//
// Design rules (mirroring readerMetadata.js / showcaseMetadata.js):
//   * NO database access in this module. The only DB-touching helper
//     (`resolveCollectionAtlasResourceIds`) takes the listing function as an
//     injected dependency so the module stays fully unit-testable without a DB
//     and the live proof can inject the real model.
//   * Collection Atlas metadata lives under `metadata.collectionAtlas` on
//     existing rora_posts / Feed V2 rows. No new table, no new scope. See
//     docs/blueprint.md §3, §4.
//   * Atlas entries are sourced reference cards (not a pure gallery): they must
//     carry notes, links, files and references first-class →
//       contentFamily = text_image, layoutFamily = masonry,
//       focusMode = contextual.
//   * Same-verse validation prevents cross-verse resource attachment; it is
//     NOT viewer access control — Resource Core still gates signed file access.
//
// Source contract: docs/blueprint.md §3, §4, §5; docs/parking3.md (Phase 1
// brief); Phase 0 preflight audit; Reader/Showcase backend precedent.

export const COLLECTION_ATLAS_KIND = "entry";
export const COLLECTION_ATLAS_RECIPE_KEY = "collection_atlas";
export const COLLECTION_ATLAS_ARCHETYPE_KEY = "boards_collections";

// Reasonable, non-taxonomy caps from docs/blueprint.md §3. They bound abuse /
// accidental bloat; they do not model a CMS. Heavy material (files, PDFs, full
// images) lives in Resource Core, referenced by id, so the post-side fields
// stay short.
const MAX_TITLE = 200;
const MAX_NOTE = 1200;
const MAX_SECTION_KEY = 80;
const MAX_SECTION_LABEL = 120;
const MAX_TAGS = 16;
const MAX_TAG_LEN = 40;
const MAX_SOURCE_LABEL = 160;
const MAX_SOURCE_URL = 2000;
const MAX_CREDIT = 160;
const MAX_RESOURCE_IDS = 50;

const DEFAULT_SECTION_KEY = "uncategorized";

// Final allowed source types. The blueprint §3 omits `text`/`pdf`, but Phase 0
// recommended including them because Resource Core supports text/pdf items; the
// Phase 1 brief adopts the widened list. `note` is the default; anything not on
// this list normalizes to `other` (resilient imports).
export const COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES = Object.freeze([
  "note",
  "link",
  "text",
  "image",
  "file",
  "pdf",
  "resource",
  "saved",
  "reference",
  "other",
]);
const SOURCE_TYPE_SET = new Set(COLLECTION_ATLAS_ALLOWED_SOURCE_TYPES);
const DEFAULT_SOURCE_TYPE = "note";

// Public, frozen view of the caps so tests / future phases can assert against
// one source of truth.
export const COLLECTION_ATLAS_METADATA_LIMITS = Object.freeze({
  title: MAX_TITLE,
  note: MAX_NOTE,
  sectionKey: MAX_SECTION_KEY,
  sectionLabel: MAX_SECTION_LABEL,
  tags: MAX_TAGS,
  tagLength: MAX_TAG_LEN,
  sourceLabel: MAX_SOURCE_LABEL,
  sourceUrl: MAX_SOURCE_URL,
  credit: MAX_CREDIT,
  resourceIds: MAX_RESOURCE_IDS,
});

// The only keys Collection Atlas metadata is allowed to carry. Anything else a
// client sends under meta.collectionAtlas is dropped (never persisted) —
// stripping is structural: normalize only ever copies these keys into output.
export const COLLECTION_ATLAS_FIELD_KEYS = Object.freeze([
  "kind",
  "title",
  "note",
  "sectionKey",
  "sectionLabel",
  "tags",
  "sourceType",
  "sourceLabel",
  "sourceUrl",
  "credit",
  "capturedAt",
  "featured",
  "pinned",
  "sortIndex",
  "resourceIds",
  "coverResourceId",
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

/** Finite number or null. Empty/blank/non-numeric → null. */
function toFiniteNumberOrNull(v) {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Slug-safe section key: lowercase, ascii, hyphen-separated, bounded. */
export function slugifySectionKey(input) {
  const s = trimStr(input).toLowerCase();
  if (!s) return "";
  const slug = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return clamp(slug, MAX_SECTION_KEY);
}

/** Human display label derived from a slug key: "field-notes" → "Field Notes". */
function deriveLabelFromKey(key) {
  const s = String(key || "").replace(/-+/g, " ").trim();
  if (!s) return "";
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const t of raw) {
    if (t == null) continue;
    const s = clamp(trimStr(t), MAX_TAG_LEN);
    if (!s) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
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

/** Exposed for callers that need the same dedupe semantics. */
export function dedupeResourceIds(raw) {
  return normalizeResourceIds(raw);
}

function normalizeIsoDate(value, fallback) {
  if (value == null || value === "") return fallback ?? null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return fallback ?? null;
  return d.toISOString();
}

/**
 * Validate + normalize a source URL. Only http/https citations are accepted;
 * everything else (javascript:, data:, ftp:, malformed) is a user-visible field
 * error so the create/update path can 400. Empty/absent → null with no error.
 *
 * @returns {{ value: (string|null), error: boolean }}
 */
function normalizeSourceUrl(raw) {
  const s = trimStr(raw);
  if (!s) return { value: null, error: false };
  let url;
  try {
    url = new URL(s);
  } catch {
    return { value: null, error: true };
  }
  const proto = String(url.protocol || "").toLowerCase();
  if (proto !== "http:" && proto !== "https:") return { value: null, error: true };
  return { value: clamp(s, MAX_SOURCE_URL), error: false };
}

/**
 * Normalize a raw `meta.collectionAtlas` payload into a safe, persistable
 * `metadata.collectionAtlas` object. When `ctx.existingCollectionAtlas` is
 * supplied (update path), unspecified fields are merged from the existing value
 * so a partial update never drops previously-saved fields — this is the merge
 * contract.
 *
 * Clear semantics: a field is cleared by sending it explicitly with an empty
 * value (e.g. `note: ""`, `tags: []`, `resourceIds: []`, `coverResourceId:
 * null`). A field that is simply absent is preserved from the existing value.
 *
 * resourceIds / coverResourceId are normalized for shape only here; same-verse
 * ownership is validated separately by `resolveCollectionAtlasResourceIds`.
 *
 * Unknown keys are dropped structurally — only the keys in
 * COLLECTION_ATLAS_FIELD_KEYS are ever read or written.
 *
 * @param {object} raw - client-supplied collectionAtlas object
 * @param {object} ctx - { mode: "create"|"update", existingCollectionAtlas, nowIso }
 * @returns {{ collectionAtlas: object, errors: string[] }}
 */
export function normalizeCollectionAtlasMetadata(raw, ctx = {}) {
  const errors = [];
  const mode = ctx.mode === "update" ? "update" : "create";
  const nowIso = ctx.nowIso || new Date().toISOString();
  const input = isPlainObject(raw) ? raw : {};
  const existing = isPlainObject(ctx.existingCollectionAtlas) ? ctx.existingCollectionAtlas : null;
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

  const atlas = { kind: COLLECTION_ATLAS_KIND };

  // title — required for an Atlas entry. On update it may be inherited.
  let title = trimStr(input.title);
  if (!title && existing) title = trimStr(existing.title);
  atlas.title = clamp(title, MAX_TITLE);
  if (!atlas.title) errors.push("collectionAtlas.title is required");

  // note — optional body note. Empty string clears it.
  if (has("note")) atlas.note = clamp(trimStr(input.note), MAX_NOTE);
  else if (existing && existing.note != null) atlas.note = clamp(trimStr(existing.note), MAX_NOTE);
  else atlas.note = "";

  // section — mutual derivation between sectionKey (slug) and sectionLabel
  // (display). Explicit values win; otherwise each derives from the other;
  // default is the "uncategorized" region.
  const labelInput = has("sectionLabel")
    ? trimStr(input.sectionLabel)
    : (existing ? trimStr(existing.sectionLabel) : "");
  const keyInput = has("sectionKey")
    ? trimStr(input.sectionKey)
    : (existing ? trimStr(existing.sectionKey) : "");

  let sectionKey = slugifySectionKey(keyInput);
  if (!sectionKey) sectionKey = slugifySectionKey(labelInput);
  if (!sectionKey) sectionKey = DEFAULT_SECTION_KEY;
  atlas.sectionKey = sectionKey;

  let sectionLabel = clamp(labelInput, MAX_SECTION_LABEL);
  if (!sectionLabel) sectionLabel = clamp(deriveLabelFromKey(sectionKey), MAX_SECTION_LABEL);
  atlas.sectionLabel = sectionLabel;

  // tags — trim, drop blanks, dedupe case-insensitively, cap count + length.
  if (has("tags")) atlas.tags = normalizeTags(input.tags);
  else if (existing && Array.isArray(existing.tags)) atlas.tags = normalizeTags(existing.tags);
  else atlas.tags = [];

  // sourceType — enum, default note, unknown → other.
  let sourceType = has("sourceType")
    ? trimStr(input.sourceType).toLowerCase()
    : (existing ? trimStr(existing.sourceType).toLowerCase() : "");
  if (!sourceType) sourceType = DEFAULT_SOURCE_TYPE;
  else if (!SOURCE_TYPE_SET.has(sourceType)) sourceType = "other";
  atlas.sourceType = sourceType;

  // sourceLabel — optional string or null. Empty clears.
  if (has("sourceLabel")) {
    atlas.sourceLabel = clamp(trimStr(input.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else if (existing && existing.sourceLabel) {
    atlas.sourceLabel = clamp(trimStr(existing.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else {
    atlas.sourceLabel = null;
  }

  // sourceUrl — optional http/https citation. Invalid scheme/malformed → 400.
  if (has("sourceUrl")) {
    const { value, error } = normalizeSourceUrl(input.sourceUrl);
    if (error) errors.push("collectionAtlas.sourceUrl must be a valid http(s) URL");
    atlas.sourceUrl = value;
  } else if (existing && existing.sourceUrl) {
    // Existing values were validated on write; re-validate defensively.
    const { value } = normalizeSourceUrl(existing.sourceUrl);
    atlas.sourceUrl = value;
  } else {
    atlas.sourceUrl = null;
  }

  // credit — optional string or null. Empty clears.
  if (has("credit")) {
    atlas.credit = clamp(trimStr(input.credit), MAX_CREDIT) || null;
  } else if (existing && existing.credit) {
    atlas.credit = clamp(trimStr(existing.credit), MAX_CREDIT) || null;
  } else {
    atlas.credit = null;
  }

  // capturedAt — ISO. Defaults to now on create; preserved on update. A
  // malformed *explicit* value is a user-visible field error (400); an absent
  // value simply inherits/defaults.
  if (has("capturedAt")) {
    const rawCap = input.capturedAt;
    if (rawCap == null || rawCap === "") {
      atlas.capturedAt = existing?.capturedAt
        ? normalizeIsoDate(existing.capturedAt, nowIso)
        : nowIso;
    } else {
      const d = new Date(rawCap);
      if (Number.isNaN(d.getTime())) {
        errors.push("collectionAtlas.capturedAt must be a valid ISO date");
        atlas.capturedAt = existing?.capturedAt || nowIso;
      } else {
        atlas.capturedAt = d.toISOString();
      }
    }
  } else if (existing && existing.capturedAt) {
    atlas.capturedAt = normalizeIsoDate(existing.capturedAt, nowIso);
  } else {
    atlas.capturedAt = mode === "create" ? nowIso : (existing?.capturedAt || nowIso);
  }

  // featured / pinned — booleans, default false.
  if (has("featured")) atlas.featured = toBool(input.featured);
  else if (existing) atlas.featured = toBool(existing.featured);
  else atlas.featured = false;

  if (has("pinned")) atlas.pinned = toBool(input.pinned);
  else if (existing) atlas.pinned = toBool(existing.pinned);
  else atlas.pinned = false;

  // sortIndex — finite number or null. Invalid coerces to null.
  if (has("sortIndex")) atlas.sortIndex = toFiniteNumberOrNull(input.sortIndex);
  else if (existing && existing.sortIndex != null) atlas.sortIndex = toFiniteNumberOrNull(existing.sortIndex);
  else atlas.sortIndex = null;

  // resourceIds — unique string array (shape only; ownership validated later).
  if (has("resourceIds")) atlas.resourceIds = normalizeResourceIds(input.resourceIds);
  else if (existing && Array.isArray(existing.resourceIds)) atlas.resourceIds = normalizeResourceIds(existing.resourceIds);
  else atlas.resourceIds = [];

  // coverResourceId — optional string or null.
  if (has("coverResourceId")) {
    atlas.coverResourceId = trimStr(input.coverResourceId) || null;
  } else if (existing && existing.coverResourceId) {
    atlas.coverResourceId = String(existing.coverResourceId);
  } else {
    atlas.coverResourceId = null;
  }

  return { collectionAtlas: atlas, errors };
}

/**
 * Thin merge wrapper: merge an incoming raw collectionAtlas payload onto an
 * existing collectionAtlas object. Equivalent to the update path of
 * normalizeCollectionAtlasMetadata.
 */
export function mergeCollectionAtlasMetadata(existingCollectionAtlas, incomingRaw, ctx = {}) {
  return normalizeCollectionAtlasMetadata(incomingRaw, {
    ...ctx,
    mode: "update",
    existingCollectionAtlas,
  });
}

/**
 * Same-verse validation for per-entry resourceIds / coverResourceId.
 *
 * Confirms each referenced resource exists, belongs to `verseId`, and is
 * active + moderation-clean (not removed/deleted). Visibility is NOT filtered
 * here: a private/member-only resource still belongs to the verse and may be
 * attached — Resource Core enforces who can actually open it. This prevents
 * cross-verse attachment without leaking access.
 *
 * The helper mirrors Reader/Showcase: it never persists unsafe ids and returns
 * the dropped ids so the caller can decide policy. Collection Atlas's create/
 * update path treats ANY dropped id as a user-visible validation failure (400)
 * rather than silently persisting the safe subset — see verseService.
 *
 * @param {{verseId:(number|string), resourceIds?:string[], coverResourceId?:(string|null)}} input
 * @param {{ listResourcesForVerse: Function }} deps - injected model fn
 * @returns {Promise<{resourceIds:string[], coverResourceId:(string|null), droppedResourceIds:string[], coverDropped:boolean}>}
 */
export async function resolveCollectionAtlasResourceIds(input = {}, deps = {}) {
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
    throw new Error("resolveCollectionAtlasResourceIds requires deps.listResourcesForVerse");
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

/** True when a compiled manifest declares the Collection Atlas recipe. Server-side guard. */
export function isCollectionAtlasManifest(manifest) {
  if (!isPlainObject(manifest)) return false;
  const recipeKey = manifest.recipe && manifest.recipe.key;
  return String(recipeKey || "") === COLLECTION_ATLAS_RECIPE_KEY;
}

/** True when a verse_recipe_instances row is the Collection Atlas recipe. */
export function isCollectionAtlasRecipeInstance(instance) {
  if (!isPlainObject(instance)) return false;
  return (
    String(instance.recipe_key || "") === COLLECTION_ATLAS_RECIPE_KEY &&
    String(instance.archetype_key || "") === COLLECTION_ATLAS_ARCHETYPE_KEY
  );
}

/**
 * Safe Collection Atlas projection for the feed item / list response. Returns
 * only metadata + resource ids — never file URLs, signed links, storage keys,
 * bucket names, or resource contents. The frontend fetches referenced
 * resources through Resource Core, which gates access. Returns null when the
 * post is not a Collection Atlas entry.
 */
export function projectCollectionAtlasMetadata(metadata) {
  const atlas = isPlainObject(metadata) ? metadata.collectionAtlas : null;
  if (!isPlainObject(atlas)) return null;
  if (String(atlas.kind || "") !== COLLECTION_ATLAS_KIND) return null;
  return {
    kind: COLLECTION_ATLAS_KIND,
    title: trimStr(atlas.title) || null,
    note: trimStr(atlas.note) || null,
    sectionKey: trimStr(atlas.sectionKey) || DEFAULT_SECTION_KEY,
    sectionLabel: trimStr(atlas.sectionLabel) || null,
    tags: normalizeTags(atlas.tags),
    sourceType: SOURCE_TYPE_SET.has(trimStr(atlas.sourceType).toLowerCase())
      ? trimStr(atlas.sourceType).toLowerCase()
      : DEFAULT_SOURCE_TYPE,
    sourceLabel: trimStr(atlas.sourceLabel) || null,
    sourceUrl: trimStr(atlas.sourceUrl) || null,
    credit: trimStr(atlas.credit) || null,
    capturedAt: atlas.capturedAt || null,
    featured: toBool(atlas.featured),
    pinned: toBool(atlas.pinned),
    sortIndex: Number.isFinite(atlas.sortIndex) ? atlas.sortIndex : null,
    resourceIds: Array.isArray(atlas.resourceIds) ? atlas.resourceIds.map(String) : [],
    coverResourceId: atlas.coverResourceId ? String(atlas.coverResourceId) : null,
  };
}

/**
 * Collection-Atlas-aware share fields. Returns `{ title, note, sourceLabel,
 * sourceType }` when the post is an Atlas entry with a title, else null so the
 * caller keeps its existing non-Atlas fallback. Only safe, display-level fields
 * are ever included — never resource data, signed URLs, or storage keys.
 * Destination/visibility rules are unchanged elsewhere (only public entries
 * reach the share payload builder).
 */
export function buildCollectionAtlasShareFields(metadata) {
  const atlas = isPlainObject(metadata) ? metadata.collectionAtlas : null;
  if (!isPlainObject(atlas)) return null;
  if (String(atlas.kind || "") !== COLLECTION_ATLAS_KIND) return null;
  const title = trimStr(atlas.title);
  if (!title) return null;
  const note = trimStr(atlas.note);
  const sourceLabel = trimStr(atlas.sourceLabel);
  const sourceType = trimStr(atlas.sourceType).toLowerCase();
  return {
    title,
    note: note || null,
    sourceLabel: sourceLabel || null,
    sourceType: sourceType && SOURCE_TYPE_SET.has(sourceType) ? sourceType : null,
  };
}

// The forced Feed V2 semantic fields for a Collection Atlas entry.
//
// NOTE on key casing (same as SHOWCASE_FEED_V2): the create/update path
// (verseModel.createVersePost / updateVersePost) and pickFeedV2Fields consume
// CAMEL-case keys (contentFamily/layoutFamily/focusMode). A snake_case constant
// spread into createVersePost would silently no-op. Atlas is NOT a pure gallery
// (contrast Showcase image_dominant): it must carry notes/links/files first
// class → text_image.
export const COLLECTION_ATLAS_FEED_V2 = Object.freeze({
  contentFamily: "text_image",
  layoutFamily: "masonry",
  focusMode: "contextual",
});
