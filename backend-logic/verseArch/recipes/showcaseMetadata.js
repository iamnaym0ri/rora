// Showcase Wall recipe (gallery_showcase.showcase_wall) — backend metadata
// data contract.
//
// Phase 1 (backend/data contract) of the Showcase Wall recipe build. This
// module is the single home for Showcase-specific metadata logic so that the
// post create/update paths, the feed item/list projections, and the share
// payload builder all agree on one shape and one set of rules.
//
// Design rules (mirroring readerMetadata.js):
//   * NO database access in this module. The only DB-touching helper
//     (`resolveShowcaseResourceIds`) takes the listing function as an injected
//     dependency so the module stays fully unit-testable without a DB and the
//     live proof can inject the real model.
//   * Showcase metadata lives under `metadata.showcase` on existing
//     rora_posts / Feed V2 rows. No new table, no new scope. See
//     docs/blueprint.md §6.
//   * Showcase works are image-first display entries:
//       contentFamily = image_dominant, layoutFamily = masonry,
//       focusMode = gallery.
//   * Same-verse validation prevents cross-verse resource attachment; it is
//     NOT viewer access control — Resource Core still gates signed file access.
//
// Source contract: docs/blueprint.md §6, §7; Showcase Wall Phase 0 preflight
// audit; Reader backend precedent (recipes/readerMetadata.js).

export const SHOWCASE_KIND = "work";
export const SHOWCASE_RECIPE_KEY = "showcase_wall";
export const SHOWCASE_ARCHETYPE_KEY = "gallery_showcase";

// Reasonable, non-taxonomy caps from docs/blueprint.md §6. They bound abuse /
// accidental bloat; they do not attempt to model a gallery system. Heavy
// material (press kits, lookbook PDFs, full-res files) lives in Resource Core,
// so the post-side fields stay short.
const MAX_TITLE = 200;
const MAX_STATEMENT = 1200;
const MAX_MEDIUM = 120;
const MAX_YEAR = 20;
const MAX_SERIES = 120;
const MAX_CREDITS = 500;
const MAX_CLIENT = 120;
const MAX_LOCATION = 120;
const MAX_DIMENSIONS = 120;
const MAX_PROCESS_NOTE = 1200;
const MAX_RESOURCE_IDS = 50;

// Optional, capped string fields. Order is stable so normalization and
// projection are deterministic.
const OPTIONAL_STRING_FIELDS = Object.freeze([
  ["statement", MAX_STATEMENT],
  ["medium", MAX_MEDIUM],
  ["year", MAX_YEAR],
  ["series", MAX_SERIES],
  ["credits", MAX_CREDITS],
  ["client", MAX_CLIENT],
  ["location", MAX_LOCATION],
  ["dimensions", MAX_DIMENSIONS],
  ["processNote", MAX_PROCESS_NOTE],
]);

// Public, frozen view of the caps so tests / future phases can assert against
// one source of truth.
export const SHOWCASE_METADATA_LIMITS = Object.freeze({
  title: MAX_TITLE,
  statement: MAX_STATEMENT,
  medium: MAX_MEDIUM,
  year: MAX_YEAR,
  series: MAX_SERIES,
  credits: MAX_CREDITS,
  client: MAX_CLIENT,
  location: MAX_LOCATION,
  dimensions: MAX_DIMENSIONS,
  processNote: MAX_PROCESS_NOTE,
  resourceIds: MAX_RESOURCE_IDS,
});

// The only keys Showcase metadata is allowed to carry. Anything else a client
// sends under meta.showcase is dropped (never persisted) — stripping is
// structural: normalize only ever copies these keys into the output object.
export const SHOWCASE_FIELD_KEYS = Object.freeze([
  "kind",
  "title",
  "statement",
  "medium",
  "year",
  "series",
  "credits",
  "featured",
  "displayOrder",
  "publishedAt",
  "resourceIds",
  "coverResourceId",
  "client",
  "location",
  "dimensions",
  "processNote",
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
 * Normalize a raw `meta.showcase` payload into a safe, persistable
 * `metadata.showcase` object. When `ctx.existingShowcase` is supplied (update
 * path), unspecified fields are merged from the existing value so a partial
 * update never drops previously-saved fields — this is the merge contract.
 *
 * Clear semantics: a field is cleared by sending it explicitly with an empty
 * value (e.g. `statement: ""`, `resourceIds: []`, `coverResourceId: null`). A
 * field that is simply absent is preserved from `existingShowcase`.
 *
 * resourceIds / coverResourceId are normalized for shape only here; same-verse
 * ownership is validated separately by `resolveShowcaseResourceIds`.
 *
 * Unknown keys are dropped structurally — only the keys in SHOWCASE_FIELD_KEYS
 * are ever read or written.
 *
 * @param {object} raw - client-supplied showcase object
 * @param {object} ctx - { mode: "create"|"update", existingShowcase, nowIso }
 * @returns {{ showcase: object, errors: string[] }}
 */
export function normalizeShowcaseMetadata(raw, ctx = {}) {
  const errors = [];
  const mode = ctx.mode === "update" ? "update" : "create";
  const nowIso = ctx.nowIso || new Date().toISOString();
  const input = isPlainObject(raw) ? raw : {};
  const existing = isPlainObject(ctx.existingShowcase) ? ctx.existingShowcase : null;
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

  const showcase = { kind: SHOWCASE_KIND };

  // title — required for a Showcase work. On update it may be inherited.
  let title = trimStr(input.title);
  if (!title && existing) title = trimStr(existing.title);
  showcase.title = clamp(title, MAX_TITLE);
  if (!showcase.title) errors.push("showcase.title is required");

  // Optional, capped string fields. Empty string clears them; absent fields
  // inherit from existing; default to "".
  for (const [key, max] of OPTIONAL_STRING_FIELDS) {
    if (has(key)) showcase[key] = clamp(trimStr(input[key]), max);
    else if (existing && existing[key] != null) showcase[key] = clamp(trimStr(existing[key]), max);
    else showcase[key] = "";
  }

  // featured — boolean, default false
  if (has("featured")) showcase.featured = toBool(input.featured);
  else if (existing) showcase.featured = toBool(existing.featured);
  else showcase.featured = false;

  // displayOrder — finite number or null. Invalid coerces to null.
  if (has("displayOrder")) showcase.displayOrder = toFiniteNumberOrNull(input.displayOrder);
  else if (existing && existing.displayOrder != null) showcase.displayOrder = toFiniteNumberOrNull(existing.displayOrder);
  else showcase.displayOrder = null;

  // publishedAt — ISO. Defaults to now on create; preserved on update.
  if (has("publishedAt")) {
    showcase.publishedAt = normalizeIsoDate(input.publishedAt, existing?.publishedAt || nowIso);
  } else if (existing && existing.publishedAt) {
    showcase.publishedAt = normalizeIsoDate(existing.publishedAt, nowIso);
  } else {
    showcase.publishedAt = mode === "create" ? nowIso : (existing?.publishedAt || nowIso);
  }

  // resourceIds — unique string array (shape only; ownership validated later)
  if (has("resourceIds")) showcase.resourceIds = normalizeResourceIds(input.resourceIds);
  else if (existing && Array.isArray(existing.resourceIds)) showcase.resourceIds = normalizeResourceIds(existing.resourceIds);
  else showcase.resourceIds = [];

  // coverResourceId — optional string or null
  if (has("coverResourceId")) {
    showcase.coverResourceId = trimStr(input.coverResourceId) || null;
  } else if (existing && existing.coverResourceId) {
    showcase.coverResourceId = String(existing.coverResourceId);
  } else {
    showcase.coverResourceId = null;
  }

  return { showcase, errors };
}

/**
 * Thin merge wrapper: merge an incoming raw showcase payload onto an existing
 * showcase object. Equivalent to the update path of normalizeShowcaseMetadata.
 */
export function mergeShowcaseMetadata(existingShowcase, incomingRaw, ctx = {}) {
  return normalizeShowcaseMetadata(incomingRaw, {
    ...ctx,
    mode: "update",
    existingShowcase,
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
export async function resolveShowcaseResourceIds(input = {}, deps = {}) {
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
    throw new Error("resolveShowcaseResourceIds requires deps.listResourcesForVerse");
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

/** True when a compiled manifest declares the Showcase recipe. Server-side guard. */
export function isShowcaseManifest(manifest) {
  if (!isPlainObject(manifest)) return false;
  const recipeKey = manifest.recipe && manifest.recipe.key;
  return String(recipeKey || "") === SHOWCASE_RECIPE_KEY;
}

/** True when a verse_recipe_instances row is the Showcase recipe. */
export function isShowcaseRecipeInstance(instance) {
  if (!isPlainObject(instance)) return false;
  return (
    String(instance.recipe_key || "") === SHOWCASE_RECIPE_KEY &&
    String(instance.archetype_key || "") === SHOWCASE_ARCHETYPE_KEY
  );
}

/**
 * Safe Showcase projection for the feed item / list response. Returns only
 * metadata + resource ids — never file URLs, signed links, storage keys, or
 * resource contents. The frontend fetches referenced resources through
 * Resource Core, which gates access. Returns null when the post is not a
 * Showcase work.
 */
export function projectShowcaseMetadata(metadata) {
  const showcase = isPlainObject(metadata) ? metadata.showcase : null;
  if (!isPlainObject(showcase)) return null;
  if (String(showcase.kind || "") !== SHOWCASE_KIND) return null;
  return {
    kind: SHOWCASE_KIND,
    title: trimStr(showcase.title) || null,
    statement: trimStr(showcase.statement) || null,
    medium: trimStr(showcase.medium) || null,
    year: trimStr(showcase.year) || null,
    series: trimStr(showcase.series) || null,
    credits: trimStr(showcase.credits) || null,
    featured: toBool(showcase.featured),
    displayOrder: Number.isFinite(showcase.displayOrder) ? showcase.displayOrder : null,
    publishedAt: showcase.publishedAt || null,
    resourceIds: Array.isArray(showcase.resourceIds) ? showcase.resourceIds.map(String) : [],
    coverResourceId: showcase.coverResourceId ? String(showcase.coverResourceId) : null,
    client: trimStr(showcase.client) || null,
    location: trimStr(showcase.location) || null,
    dimensions: trimStr(showcase.dimensions) || null,
    processNote: trimStr(showcase.processNote) || null,
  };
}

/**
 * Showcase-aware share fields. Returns `{ title, statement }` when the post is
 * a Showcase work with a title, else null so the caller keeps its existing
 * non-Showcase fallback. Destination/visibility rules are unchanged elsewhere
 * (only public works reach the share payload builder).
 */
export function buildShowcaseShareFields(metadata) {
  const showcase = isPlainObject(metadata) ? metadata.showcase : null;
  if (!isPlainObject(showcase)) return null;
  if (String(showcase.kind || "") !== SHOWCASE_KIND) return null;
  const title = trimStr(showcase.title);
  if (!title) return null;
  const statement = trimStr(showcase.statement);
  return { title, statement: statement || null };
}

// The forced Feed V2 semantic fields for a Showcase work.
//
// NOTE on key casing: the brief / Phase 0 audit suggested a snake_case shape
// ({ content_family, layout_family, focus_mode }). The repo's create/update
// path (sharedModels.createVersePost / updateVersePost via verseService) and
// pickFeedV2Fields consume CAMEL-case keys (contentFamily/layoutFamily/
// focusMode), exactly like READER_FEED_V2. A snake_case constant spread into
// createVersePost would silently no-op and the gallery semantics would not be
// forced. So this constant is camelCase to match how it is actually consumed.
export const SHOWCASE_FEED_V2 = Object.freeze({
  contentFamily: "image_dominant",
  layoutFamily: "masonry",
  focusMode: "gallery",
});
