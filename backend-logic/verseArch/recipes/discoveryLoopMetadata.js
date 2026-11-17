// Discovery Loop recipe (media_social.discovery_loop) — backend metadata data
// contract.
//
// Phase 1 (backend/data contract) of the Discovery Loop recipe build. This
// module is the single home for Discovery-Loop-specific metadata logic so that
// the post create/update paths, the feed item/list projections, and the share
// payload builder all agree on one shape and one set of rules.
//
// Design rules (mirroring readerMetadata.js / showcaseMetadata.js /
// collectionAtlasMetadata.js):
//   * NO database access in this module. The only DB-touching helper
//     (`resolveDiscoveryLoopResourceIds`) takes the listing function as an
//     injected dependency so the module stays fully unit-testable without a DB
//     and the live proof can inject the real model.
//   * Discovery Loop metadata lives under `metadata.discoveryLoop` on existing
//     rora_posts / Feed V2 rows. No new table, no new scope. See
//     docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical recipe definition) and
//     docs/parking3.md (Phase 1 brief).
//   * Discovery Loop posts are media-first fast-discovery entries:
//       contentFamily = image_dominant, layoutFamily = masonry,
//       focusMode = gallery.
//   * Same-verse validation prevents cross-verse resource attachment; it is
//     NOT viewer access control — Resource Core still gates signed file access.
//
// Contract boundaries this module enforces (Phase 0 preflight audit §3, §5):
//   * `featured`, `pinned`, `sortIndex` are MANAGER-OWNED. A non-manager caller
//     can never set or change them (ctx.isManager gate; defaults false/false/
//     null; on update they inherit the existing value regardless of input).
//   * Ranking / vector / profile / signal fields (loopScore, rankingScore,
//     tasteVector, embedding, clusterIds, hiddenForUsers, interestWeights,
//     profile, vector, signals, …) are NEVER persisted. Stripping is structural:
//     normalize only ever copies the keys in DISCOVERY_LOOP_FIELD_KEYS into
//     output, so anything else a client sends is dropped.
//   * `mediaType` is display/facet metadata only — server-derived from uploaded
//     media / existing media / content, with the client value treated as a hint.
//     No video understanding or embedding is claimed here.

export const DISCOVERY_LOOP_KIND = "media_post";
export const DISCOVERY_LOOP_RECIPE_KEY = "discovery_loop";
export const DISCOVERY_LOOP_ARCHETYPE_KEY = "media_social";

// Reasonable, non-taxonomy caps from docs/parking3.md §"Metadata Limits / Rules".
// They bound abuse / accidental bloat; they do not model a CMS. Heavy material
// (files, PDFs, full images) lives in Resource Core, referenced by id, so the
// post-side fields stay short.
const MAX_TITLE = 160;
const MAX_CAPTION = 1200;
const MAX_PROMPT_KEY = 80;
const MAX_PROMPT_LABEL = 120;
const MAX_DROP_KEY = 80;
const MAX_DROP_LABEL = 120;
const MAX_TAGS = 16;
const MAX_MOOD_TAGS = 8;
const MAX_INTEREST_TAGS = 16;
const MAX_TAG_LEN = 40;
const MAX_SOURCE_LABEL = 160;
const MAX_SOURCE_URL = 2000;
const MAX_CREDIT = 200;
const MAX_RESOURCE_IDS = 50;

// Allowed source types (docs/parking3.md). Anything not on this list normalizes
// to `other` (resilient imports). `original` is the default — a media post is
// assumed to be the poster's own work unless declared otherwise.
export const DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES = Object.freeze([
  "original",
  "link",
  "resource",
  "remix",
  "reference",
  "other",
]);
const SOURCE_TYPE_SET = new Set(DISCOVERY_LOOP_ALLOWED_SOURCE_TYPES);
const DEFAULT_SOURCE_TYPE = "original";

// Allowed media types (docs/parking3.md). Facet metadata only. Unknown values
// normalize to `other`; server derivation is preferred over the client hint.
export const DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES = Object.freeze([
  "image",
  "video",
  "gif",
  "text_image",
  "link",
  "mixed",
  "other",
]);
const MEDIA_TYPE_SET = new Set(DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES);
const DEFAULT_MEDIA_TYPE = "other";

// Public, frozen view of the caps so tests / future phases can assert against
// one source of truth.
export const DISCOVERY_LOOP_METADATA_LIMITS = Object.freeze({
  title: MAX_TITLE,
  caption: MAX_CAPTION,
  promptKey: MAX_PROMPT_KEY,
  promptLabel: MAX_PROMPT_LABEL,
  dropKey: MAX_DROP_KEY,
  dropLabel: MAX_DROP_LABEL,
  tags: MAX_TAGS,
  moodTags: MAX_MOOD_TAGS,
  interestTags: MAX_INTEREST_TAGS,
  tagLength: MAX_TAG_LEN,
  sourceLabel: MAX_SOURCE_LABEL,
  sourceUrl: MAX_SOURCE_URL,
  credit: MAX_CREDIT,
  resourceIds: MAX_RESOURCE_IDS,
});

// The only keys Discovery Loop metadata is allowed to carry. Anything else a
// client sends under meta.discoveryLoop is dropped (never persisted) — stripping
// is structural: normalize only ever copies these keys into the output object.
// This is also the wall that keeps rejected score/vector/profile/signal fields
// out (loopScore, rankingScore, tasteVector, embedding, clusterIds, profile,
// vector, signals, hiddenForUsers, interestWeights, …).
export const DISCOVERY_LOOP_FIELD_KEYS = Object.freeze([
  "kind",
  "title",
  "caption",
  "mediaType",
  "promptKey",
  "promptLabel",
  "dropKey",
  "dropLabel",
  "tags",
  "moodTags",
  "interestTags",
  "sourceType",
  "sourceLabel",
  "sourceUrl",
  "credit",
  "featured",
  "pinned",
  "sortIndex",
  "resourceIds",
  "coverResourceId",
  "capturedAt",
  "updatedAt",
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

/** Slug-safe key: lowercase, ascii, hyphen-separated, bounded. */
export function slugifyDiscoveryKey(input, max = MAX_PROMPT_KEY) {
  const s = trimStr(input).toLowerCase();
  if (!s) return "";
  const slug = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return clamp(slug, max);
}

function normalizeTagArray(raw, maxCount) {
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
    if (out.length >= maxCount) break;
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

/** Normalize a client media-type hint to the allowed enum (unknown → other). */
function normalizeMediaType(v) {
  const s = trimStr(v).toLowerCase();
  if (!s) return DEFAULT_MEDIA_TYPE;
  return MEDIA_TYPE_SET.has(s) ? s : DEFAULT_MEDIA_TYPE;
}

/** Normalize a client source-type to the allowed enum (empty → original, unknown → other). */
function normalizeSourceType(v) {
  const s = trimStr(v).toLowerCase();
  if (!s) return DEFAULT_SOURCE_TYPE;
  return SOURCE_TYPE_SET.has(s) ? s : "other";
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
 * Resolve an optional slug+label pair (prompt / drop). Both fields are optional
 * and default to null (unlike Collection Atlas's mandatory section). Semantics
 * mirror Collection Atlas section derivation:
 *   * an explicit key wins; otherwise the key is inherited (update) or derived
 *     from the label;
 *   * the label is trimmed/clamped, or inherited when omitted;
 *   * clear-on-update: sending an empty label with no explicit key clears both.
 */
function resolveKeyLabelPair(has, input, existing, keyName, labelName, maxKey, maxLabel) {
  const hasKey = has(keyName);
  const hasLabel = has(labelName);

  const labelInput = hasLabel
    ? trimStr(input[labelName])
    : (existing ? trimStr(existing[labelName]) : "");
  const keyInput = hasKey
    ? trimStr(input[keyName])
    : (existing ? trimStr(existing[keyName]) : "");

  // Explicit clear of the pair: label sent empty with no explicit key.
  if (hasLabel && !labelInput && !hasKey) return { key: null, label: null };

  let key = slugifyDiscoveryKey(keyInput, maxKey);
  if (!key) key = slugifyDiscoveryKey(labelInput, maxKey);

  const label = clamp(labelInput, maxLabel);
  return { key: key || null, label: label || null };
}

/**
 * Signature of a single media item: "video" | "gif" | "image" | null. Reads
 * whatever type hints the media item carries (explicit mime, the persisted
 * `kind` from buildMediaFromMetaAndFiles, or a url/name file extension). Kept
 * defensive because Phase 1 does not add a mime column — `kind` is
 * image|video and a `.gif` is only distinguishable via extension.
 */
function mediaItemSignature(m) {
  if (!isPlainObject(m)) return null;
  const mime = String(
    m.type || m.mime || m.mimeType || m.contentType || m.content_type || ""
  ).toLowerCase();
  const kind = String(m.kind || "").toLowerCase();
  const ref = String(m.url || m.name || m.storagePath || m.storage_path || "").toLowerCase();
  const clean = ref.split(/[?#]/)[0];
  const ext = clean.includes(".") ? clean.slice(clean.lastIndexOf(".") + 1) : "";

  const VIDEO_EXT = new Set(["mp4", "webm", "mov", "m4v", "ogv"]);
  const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "avif", "heic", "heif", "bmp", "tif", "tiff"]);

  // Release 2.2.19i: an animated upload may be stored as animated WebP, marked `animated` on its media item.
  const isGif = mime === "image/gif" || ext === "gif" || m.animated === true;
  const isVideo = mime.startsWith("video/") || kind === "video" || VIDEO_EXT.has(ext);
  const isImage = (mime.startsWith("image/") && mime !== "image/gif") || IMAGE_EXT.has(ext) || (kind === "image" && !isGif);

  if (isVideo) return "video";
  if (isGif) return "gif";
  if (isImage) return "image";
  return null;
}

/**
 * Derive a display `mediaType` as safely as the request context allows. Server
 * derivation is preferred over the client hint. `mediaType` is facet/display
 * metadata only — no video understanding is implied.
 *
 * Priority:
 *   1. media present → video / gif / image, or `mixed` when both video and
 *      image/gif are present;
 *   2. no media but a sourceUrl → `link`;
 *   3. a meaningful client hint (a valid enum value other than the `other`
 *      fallback) → hint (keeps prior intent stable on metadata-only updates);
 *   4. text present (title/caption) in the image-dominant loop → `text_image`;
 *   5. `other`.
 *
 * @param {{ media?:any[], sourceUrl?:string, hasText?:boolean, hint?:string }} input
 * @returns {string} one of DISCOVERY_LOOP_ALLOWED_MEDIA_TYPES
 */
export function deriveDiscoveryLoopMediaType(input = {}) {
  const media = Array.isArray(input.media) ? input.media : [];
  const sourceUrl = trimStr(input.sourceUrl);
  const hasText = !!input.hasText;
  const hint = normalizeMediaType(input.hint);

  let hasVideo = false;
  let hasGif = false;
  let hasImage = false;
  for (const m of media) {
    const sig = mediaItemSignature(m);
    if (sig === "video") hasVideo = true;
    else if (sig === "gif") hasGif = true;
    else if (sig === "image") hasImage = true;
  }

  if (hasVideo && (hasImage || hasGif)) return "mixed";
  if (hasVideo) return "video";
  if (hasGif) return "gif";
  if (hasImage) return "image";

  if (sourceUrl) return "link";
  if (hint && hint !== DEFAULT_MEDIA_TYPE) return hint;
  if (hasText) return "text_image";
  return DEFAULT_MEDIA_TYPE;
}

/**
 * Normalize a raw `meta.discoveryLoop` payload into a safe, persistable
 * `metadata.discoveryLoop` object. When `ctx.existingDiscoveryLoop` is supplied
 * (update path), unspecified fields are merged from the existing value so a
 * partial update never drops previously-saved fields — this is the merge
 * contract.
 *
 * Clear semantics: a field is cleared by sending it explicitly with an empty
 * value (e.g. `caption: ""`, `tags: []`, `resourceIds: []`, `coverResourceId:
 * null`, `promptLabel: ""`). A field that is simply absent is preserved from the
 * existing value.
 *
 * Manager-owned fields (`featured`, `pinned`, `sortIndex`) are only writable
 * when `ctx.isManager === true`. For a non-manager caller they default to
 * false/false/null on create, and inherit the existing value on update
 * regardless of what the client sends — a member can never self-feature/pin.
 *
 * `title` and `caption` are OPTIONAL here (Discovery Loop allows media-first
 * posts). The media-or-caption content requirement is enforced by the caller
 * (verseService), not this pure helper.
 *
 * resourceIds / coverResourceId are normalized for shape only here; same-verse
 * ownership is validated separately by `resolveDiscoveryLoopResourceIds`.
 *
 * `mediaType` is normalized to the enum here as a hint; the caller overrides it
 * with `deriveDiscoveryLoopMediaType` using the actual uploaded media.
 *
 * Unknown keys are dropped structurally — only DISCOVERY_LOOP_FIELD_KEYS are
 * ever read or written.
 *
 * @param {object} raw - client-supplied discoveryLoop object
 * @param {object} ctx - { mode:"create"|"update", existingDiscoveryLoop, nowIso, isManager }
 * @returns {{ discoveryLoop: object, errors: string[] }}
 */
export function normalizeDiscoveryLoopMetadata(raw, ctx = {}) {
  const errors = [];
  const mode = ctx.mode === "update" ? "update" : "create";
  const nowIso = ctx.nowIso || new Date().toISOString();
  const isManager = ctx.isManager === true;
  const input = isPlainObject(raw) ? raw : {};
  const existing = isPlainObject(ctx.existingDiscoveryLoop) ? ctx.existingDiscoveryLoop : null;
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

  const dl = { kind: DISCOVERY_LOOP_KIND };

  // title — optional. Empty string clears it.
  if (has("title")) dl.title = clamp(trimStr(input.title), MAX_TITLE) || null;
  else if (existing && existing.title) dl.title = clamp(trimStr(existing.title), MAX_TITLE) || null;
  else dl.title = null;

  // caption — optional metadata caption override (not the canonical post
  // caption). Empty string clears it.
  if (has("caption")) dl.caption = clamp(trimStr(input.caption), MAX_CAPTION) || null;
  else if (existing && existing.caption) dl.caption = clamp(trimStr(existing.caption), MAX_CAPTION) || null;
  else dl.caption = null;

  // mediaType — normalized hint (server derivation overrides downstream).
  if (has("mediaType")) dl.mediaType = normalizeMediaType(input.mediaType);
  else if (existing && existing.mediaType) dl.mediaType = normalizeMediaType(existing.mediaType);
  else dl.mediaType = DEFAULT_MEDIA_TYPE;

  // prompt — optional slug+label pair.
  const prompt = resolveKeyLabelPair(has, input, existing, "promptKey", "promptLabel", MAX_PROMPT_KEY, MAX_PROMPT_LABEL);
  dl.promptKey = prompt.key;
  dl.promptLabel = prompt.label;

  // drop — optional slug+label pair.
  const drop = resolveKeyLabelPair(has, input, existing, "dropKey", "dropLabel", MAX_DROP_KEY, MAX_DROP_LABEL);
  dl.dropKey = drop.key;
  dl.dropLabel = drop.label;

  // tags / moodTags / interestTags — trim, drop blanks, dedupe ci, cap.
  if (has("tags")) dl.tags = normalizeTagArray(input.tags, MAX_TAGS);
  else if (existing && Array.isArray(existing.tags)) dl.tags = normalizeTagArray(existing.tags, MAX_TAGS);
  else dl.tags = [];

  if (has("moodTags")) dl.moodTags = normalizeTagArray(input.moodTags, MAX_MOOD_TAGS);
  else if (existing && Array.isArray(existing.moodTags)) dl.moodTags = normalizeTagArray(existing.moodTags, MAX_MOOD_TAGS);
  else dl.moodTags = [];

  if (has("interestTags")) dl.interestTags = normalizeTagArray(input.interestTags, MAX_INTEREST_TAGS);
  else if (existing && Array.isArray(existing.interestTags)) dl.interestTags = normalizeTagArray(existing.interestTags, MAX_INTEREST_TAGS);
  else dl.interestTags = [];

  // sourceType — enum, default original, unknown → other.
  if (has("sourceType")) dl.sourceType = normalizeSourceType(input.sourceType);
  else if (existing && existing.sourceType) dl.sourceType = normalizeSourceType(existing.sourceType);
  else dl.sourceType = DEFAULT_SOURCE_TYPE;

  // sourceLabel — optional string or null. Empty clears.
  if (has("sourceLabel")) {
    dl.sourceLabel = clamp(trimStr(input.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else if (existing && existing.sourceLabel) {
    dl.sourceLabel = clamp(trimStr(existing.sourceLabel), MAX_SOURCE_LABEL) || null;
  } else {
    dl.sourceLabel = null;
  }

  // sourceUrl — optional http/https citation. Invalid scheme/malformed → 400.
  if (has("sourceUrl")) {
    const { value, error } = normalizeSourceUrl(input.sourceUrl);
    if (error) errors.push("discoveryLoop.sourceUrl must be a valid http(s) URL");
    dl.sourceUrl = value;
  } else if (existing && existing.sourceUrl) {
    const { value } = normalizeSourceUrl(existing.sourceUrl);
    dl.sourceUrl = value;
  } else {
    dl.sourceUrl = null;
  }

  // credit — optional string or null. Empty clears.
  if (has("credit")) {
    dl.credit = clamp(trimStr(input.credit), MAX_CREDIT) || null;
  } else if (existing && existing.credit) {
    dl.credit = clamp(trimStr(existing.credit), MAX_CREDIT) || null;
  } else {
    dl.credit = null;
  }

  // featured / pinned — MANAGER-OWNED booleans. Non-managers can never set or
  // change them; on create default false, on update inherit existing.
  if (isManager && has("featured")) dl.featured = toBool(input.featured);
  else if (existing) dl.featured = toBool(existing.featured);
  else dl.featured = false;

  if (isManager && has("pinned")) dl.pinned = toBool(input.pinned);
  else if (existing) dl.pinned = toBool(existing.pinned);
  else dl.pinned = false;

  // sortIndex — MANAGER-OWNED finite number or null.
  if (isManager && has("sortIndex")) dl.sortIndex = toFiniteNumberOrNull(input.sortIndex);
  else if (existing && existing.sortIndex != null) dl.sortIndex = toFiniteNumberOrNull(existing.sortIndex);
  else dl.sortIndex = null;

  // resourceIds — unique string array (shape only; ownership validated later).
  if (has("resourceIds")) dl.resourceIds = normalizeResourceIds(input.resourceIds);
  else if (existing && Array.isArray(existing.resourceIds)) dl.resourceIds = normalizeResourceIds(existing.resourceIds);
  else dl.resourceIds = [];

  // coverResourceId — optional string or null.
  if (has("coverResourceId")) {
    dl.coverResourceId = trimStr(input.coverResourceId) || null;
  } else if (existing && existing.coverResourceId) {
    dl.coverResourceId = String(existing.coverResourceId);
  } else {
    dl.coverResourceId = null;
  }

  // capturedAt — ISO. Defaults to now on create; preserved on update. A
  // malformed *explicit* value is a user-visible field error (400); an absent
  // value simply inherits/defaults.
  if (has("capturedAt")) {
    const rawCap = input.capturedAt;
    if (rawCap == null || rawCap === "") {
      dl.capturedAt = existing?.capturedAt
        ? normalizeIsoDate(existing.capturedAt, nowIso)
        : nowIso;
    } else {
      const d = new Date(rawCap);
      if (Number.isNaN(d.getTime())) {
        errors.push("discoveryLoop.capturedAt must be a valid ISO date");
        dl.capturedAt = existing?.capturedAt || nowIso;
      } else {
        dl.capturedAt = d.toISOString();
      }
    }
  } else if (existing && existing.capturedAt) {
    dl.capturedAt = normalizeIsoDate(existing.capturedAt, nowIso);
  } else {
    dl.capturedAt = mode === "create" ? nowIso : (existing?.capturedAt || nowIso);
  }

  // updatedAt — server-owned; always stamped now. Client input is ignored.
  dl.updatedAt = nowIso;

  return { discoveryLoop: dl, errors };
}

/**
 * Thin merge wrapper: merge an incoming raw discoveryLoop payload onto an
 * existing discoveryLoop object. Equivalent to the update path of
 * normalizeDiscoveryLoopMetadata.
 */
export function mergeDiscoveryLoopMetadata(existingDiscoveryLoop, incomingRaw, ctx = {}) {
  return normalizeDiscoveryLoopMetadata(incomingRaw, {
    ...ctx,
    mode: "update",
    existingDiscoveryLoop,
  });
}

/**
 * Same-verse validation for per-post resourceIds / coverResourceId.
 *
 * Confirms each referenced resource exists, belongs to `verseId`, and is
 * active + moderation-clean (not removed/deleted). Visibility is NOT filtered
 * here: a private/member-only resource still belongs to the verse and may be
 * attached — Resource Core enforces who can actually open it. This prevents
 * cross-verse attachment without leaking access.
 *
 * The helper mirrors Reader/Showcase/Collection Atlas: it never persists unsafe
 * ids and returns the dropped ids so the caller can decide policy. Discovery
 * Loop's create/update path treats ANY dropped id as a user-visible validation
 * failure (400) rather than silently persisting the safe subset.
 *
 * @param {{verseId:(number|string), resourceIds?:string[], coverResourceId?:(string|null)}} input
 * @param {{ listResourcesForVerse: Function }} deps - injected model fn
 * @returns {Promise<{resourceIds:string[], coverResourceId:(string|null), droppedResourceIds:string[], coverDropped:boolean}>}
 */
export async function resolveDiscoveryLoopResourceIds(input = {}, deps = {}) {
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
    throw new Error("resolveDiscoveryLoopResourceIds requires deps.listResourcesForVerse");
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

/** True when a compiled manifest declares the Discovery Loop recipe. Server-side guard. */
export function isDiscoveryLoopManifest(manifest) {
  if (!isPlainObject(manifest)) return false;
  const recipeKey = manifest.recipe && manifest.recipe.key;
  return String(recipeKey || "") === DISCOVERY_LOOP_RECIPE_KEY;
}

/** True when a verse_recipe_instances row is the Discovery Loop recipe. */
export function isDiscoveryLoopRecipeInstance(instance) {
  if (!isPlainObject(instance)) return false;
  return (
    String(instance.recipe_key || "") === DISCOVERY_LOOP_RECIPE_KEY &&
    String(instance.archetype_key || "") === DISCOVERY_LOOP_ARCHETYPE_KEY
  );
}

/**
 * Safe Discovery Loop projection for the feed item / list response. Returns
 * only metadata + resource ids — never file URLs, signed links, storage keys,
 * bucket names, or resource contents, and never ranking scores, vectors,
 * profile fields, or signal internals (structurally impossible: only the safe
 * display keys are ever read). The frontend fetches referenced resources
 * through Resource Core, which gates access. Returns null when the post is not
 * a Discovery Loop media post.
 */
export function projectDiscoveryLoopMetadata(metadata) {
  const dl = isPlainObject(metadata) ? metadata.discoveryLoop : null;
  if (!isPlainObject(dl)) return null;
  if (String(dl.kind || "") !== DISCOVERY_LOOP_KIND) return null;
  return {
    kind: DISCOVERY_LOOP_KIND,
    title: trimStr(dl.title) || null,
    caption: trimStr(dl.caption) || null,
    mediaType: normalizeMediaType(dl.mediaType),
    promptKey: trimStr(dl.promptKey) || null,
    promptLabel: trimStr(dl.promptLabel) || null,
    dropKey: trimStr(dl.dropKey) || null,
    dropLabel: trimStr(dl.dropLabel) || null,
    tags: normalizeTagArray(dl.tags, MAX_TAGS),
    moodTags: normalizeTagArray(dl.moodTags, MAX_MOOD_TAGS),
    interestTags: normalizeTagArray(dl.interestTags, MAX_INTEREST_TAGS),
    sourceType: SOURCE_TYPE_SET.has(trimStr(dl.sourceType).toLowerCase())
      ? trimStr(dl.sourceType).toLowerCase()
      : DEFAULT_SOURCE_TYPE,
    sourceLabel: trimStr(dl.sourceLabel) || null,
    sourceUrl: trimStr(dl.sourceUrl) || null,
    credit: trimStr(dl.credit) || null,
    featured: toBool(dl.featured),
    pinned: toBool(dl.pinned),
    sortIndex: Number.isFinite(dl.sortIndex) ? dl.sortIndex : null,
    resourceIds: Array.isArray(dl.resourceIds) ? dl.resourceIds.map(String) : [],
    coverResourceId: dl.coverResourceId ? String(dl.coverResourceId) : null,
    capturedAt: dl.capturedAt || null,
    updatedAt: dl.updatedAt || null,
  };
}

/**
 * Discovery-Loop-aware share fields. Returns safe public display fields when the
 * post is a Discovery Loop media post that carries at least a title, caption,
 * prompt, or drop label; else null so the caller keeps its existing non-recipe
 * fallback. Only safe, display-level fields are ever included — never resource
 * data, signed URLs, storage keys, ranking scores, vectors, or profiles.
 * Destination/visibility rules are unchanged elsewhere (only public posts reach
 * the share payload builder).
 */
export function buildDiscoveryLoopShareFields(metadata) {
  const dl = isPlainObject(metadata) ? metadata.discoveryLoop : null;
  if (!isPlainObject(dl)) return null;
  if (String(dl.kind || "") !== DISCOVERY_LOOP_KIND) return null;

  const title = trimStr(dl.title);
  const caption = trimStr(dl.caption);
  const promptLabel = trimStr(dl.promptLabel);
  const dropLabel = trimStr(dl.dropLabel);
  const sourceLabel = trimStr(dl.sourceLabel);
  const mediaTypeRaw = trimStr(dl.mediaType).toLowerCase();
  const mediaType = MEDIA_TYPE_SET.has(mediaTypeRaw) && mediaTypeRaw !== DEFAULT_MEDIA_TYPE
    ? mediaTypeRaw
    : null;

  if (!title && !caption && !promptLabel && !dropLabel) return null;

  return {
    title: title || null,
    summary: caption || null,
    promptLabel: promptLabel || null,
    dropLabel: dropLabel || null,
    sourceLabel: sourceLabel || null,
    mediaType,
  };
}

// The forced Feed V2 semantic fields for a Discovery Loop media post.
//
// NOTE on key casing (same as SHOWCASE_FEED_V2 / COLLECTION_ATLAS_FEED_V2): the
// create/update path (verseModel.createVersePost / updateVersePost) and
// pickFeedV2Fields consume CAMEL-case keys (contentFamily/layoutFamily/
// focusMode). A snake_case constant spread into createVersePost would silently
// no-op. Discovery Loop is a media-first discovery surface → image_dominant /
// masonry / gallery (docs/parking3.md Feed V2 contract).
export const DISCOVERY_LOOP_FEED_V2 = Object.freeze({
  contentFamily: "image_dominant",
  layoutFamily: "masonry",
  focusMode: "gallery",
});
