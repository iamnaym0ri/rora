// Reader structural layout selection — the server-side authority.
//
// A Reader layout is STRUCTURAL configuration: it decides the arrangement of the
// recipe's own surfaces. It is NOT a Design Studio visual property, it is not
// part of any Shape Contract, and it never travels through presentation
// overrides. Every layout consumes the exact same Design Studio projection (the
// frozen eight surfaces / twelve editable coordinates), the same permissions,
// the same work/discussion/Resource authorities and the same Command launcher as
// the canonical arrangement.
//
// This module is the ONLY place the server decides which layout a Reader Verse
// has. It is deliberately free of I/O: no supabase client, no environment read,
// no request object, no logger. It is pure data + pure functions so the create
// boundary, the recipe-state projection and the contract tests can all share one
// vocabulary. It mirrors `channelHub/layoutSelection.js` exactly in shape and in
// posture — deliberately, so the two cannot drift into two different rule sets —
// while keeping a SEPARATE namespace, a separate identifier shape and a separate
// runtime-flags coordinate.
//
// Durable home (no migration, no new table, no new RPC):
//   verse_recipe_instances.runtime_flags.reader.layoutId
// `runtime_flags` is an existing jsonb column that the existing atomic creation
// RPC (`create_verse_with_recipe_instance`) already persists in the SAME
// transaction that writes the Verse, and whose sibling namespaces are already
// preserved by the Design Studio binding lifecycle writer.
//
// Compatibility: an absent value resolves to the canonical Ink Archive, so every
// Reader Verse created before this coordinate existed keeps rendering exactly as
// it does today. A present-but-unregistered value NEVER crosses the HTTP
// boundary verbatim — it is projected as one bounded constant that no frontend
// registry knows, which makes the client fail closed onto its typed unavailable
// surface instead of selecting an arbitrary root.

export const READER_LAYOUT_ARCHETYPE_KEY = "editorial_journal";
export const READER_LAYOUT_RECIPE_KEY = "reader";
export const READER_LAYOUT_RECIPE_VERSION = "1";

export const READER_LAYOUT = Object.freeze({
  INK_ARCHIVE: "reader.layout.ink_archive.v1",
  READING_ROOM: "reader.layout.reading_room.v1",
  BROADSHEET: "reader.layout.broadsheet.v1",
});

export const READER_CANONICAL_LAYOUT = READER_LAYOUT.INK_ARCHIVE;

// Projected in place of a stored value that is present but not registered. It is
// intentionally NOT a member of the allowlist, so the frontend registry refuses
// it and renders the typed layout-unavailable surface. Keeping it constant means
// an attacker-controlled durable string can never reach a client.
export const READER_LAYOUT_UNRECOGNIZED = "reader.layout.unrecognized";

// The one runtime-flags coordinate. Namespaced so it sits beside — and never
// collides with — the existing `designStudio` and `channelHub` namespaces on the
// same row.
export const READER_LAYOUT_FLAG_NAMESPACE = "reader";
export const READER_LAYOUT_FLAG_KEY = "layoutId";

// User-facing metadata. The frontend keeps its own hardcoded copy (it must not
// trust a label merely because the server sent it);
// `tests/readerLayoutSelectionContract.mjs` asserts the two cannot diverge.
export const READER_LAYOUT_ENTRIES = Object.freeze([
  Object.freeze({
    id: READER_LAYOUT.INK_ARCHIVE,
    label: "Ink Archive",
    summary: "The published archive as it reads today: masthead, curator, featured, then the works index.",
    intent: "Suits an archive with a clear front \u2014 something to lead with, and a body of past "
      + "work behind it. Prefer it when new pieces matter more than old ones, and a reader "
      + "arriving cold should be handed one thing to read first.",
    canonical: true,
  }),
  Object.freeze({
    id: READER_LAYOUT.READING_ROOM,
    label: "Reading Room",
    summary: "A standing index keeps the whole archive — rooms, topics, curator, sources — beside the reading canvas.",
    intent: "Suits an archive whose value is the whole collection rather than the latest entry "
      + "— reference writing, long-running research, anything read by looking things up. "
      + "Prefer it when readers arrive knowing what they want, and losing your place in the "
      + "index would be the real cost.",
    canonical: false,
  }),
  Object.freeze({
    id: READER_LAYOUT.BROADSHEET,
    label: "Broadsheet",
    summary: "The current publication leads the page, with the catalogue, curator and sources following like a printed sheet.",
    intent: "Suits an archive that publishes in issues or on a rhythm \u2014 a column, a "
      + "newsletter, a periodical. Prefer it when \"the current one\" is a meaningful idea and "
      + "readers come back for what is new rather than to search what came before.",
    canonical: false,
  }),
]);

const ALLOWED_LAYOUT_IDS = Object.freeze(READER_LAYOUT_ENTRIES.map((entry) => entry.id));
const ALLOWED_LAYOUT_ID_SET = new Set(ALLOWED_LAYOUT_IDS);

// The exact bounded semantic form every registered id takes. A path, a module
// specifier, a CSS class, a URL, a filename or an oversized blob cannot match it
// even before the allowlist is consulted. It is ALSO what rejects a Channel Hub
// identifier submitted for the Reader recipe.
const LAYOUT_ID_SHAPE = /^reader\.layout\.[a-z0-9_]{1,48}\.v[0-9]{1,3}$/;
const MAX_LAYOUT_ID_LENGTH = 96;

export function readerLayoutIds() {
  return ALLOWED_LAYOUT_IDS.slice();
}

export function isRegisteredReaderLayout(value) {
  return typeof value === "string" && ALLOWED_LAYOUT_ID_SET.has(value);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Identity gate. A layout belonging to this recipe can only ever be applied to
// this recipe, at this version.
export function isReaderLayoutIdentity({ archetypeKey, recipeKey, recipeVersion } = {}) {
  return String(archetypeKey || "").trim() === READER_LAYOUT_ARCHETYPE_KEY
    && String(recipeKey || "").trim() === READER_LAYOUT_RECIPE_KEY
    && String(recipeVersion == null || recipeVersion === "" ? READER_LAYOUT_RECIPE_VERSION : recipeVersion).trim()
      === READER_LAYOUT_RECIPE_VERSION;
}

export const READER_LAYOUT_ERROR = Object.freeze({
  NOT_A_STRING: "reader_layout_must_be_a_string",
  MALFORMED: "reader_layout_is_malformed",
  UNKNOWN: "reader_layout_is_not_registered",
  WRONG_RECIPE: "reader_layout_requires_the_reader_recipe",
});

/**
 * Authoritative validation for a CLIENT-SUPPLIED layout selection at the
 * creation boundary. The browser may offer the three registered choices; this
 * function is what actually decides.
 *
 * Rules:
 *   · absent / empty selection      -> canonical Ink Archive, for compatibility;
 *   · a non-Reader recipe that supplies ANY layout -> rejected outright, so a
 *     layout can never be smuggled onto another recipe;
 *   · a non-string, oversized, or non-semantic value -> rejected (never a path,
 *     module name, CSS class or component import). A Channel Hub identifier
 *     submitted for the Reader recipe fails HERE, on shape;
 *   · anything outside the exact allowlist -> rejected;
 *   · a non-Reader recipe with no selection -> `layoutId: null` (the field
 *     simply does not exist for that recipe).
 *
 * @returns {{ ok: true, layoutId: string|null } | { ok: false, code: string, message: string }}
 */
export function validateReaderLayoutSelection({
  archetypeKey,
  recipeKey,
  recipeVersion,
  requestedLayoutId,
} = {}) {
  const eligible = isReaderLayoutIdentity({ archetypeKey, recipeKey, recipeVersion });
  const absent = requestedLayoutId === undefined
    || requestedLayoutId === null
    || requestedLayoutId === "";

  if (!eligible) {
    if (absent) return { ok: true, layoutId: null };
    return {
      ok: false,
      code: READER_LAYOUT_ERROR.WRONG_RECIPE,
      message: "A Reader layout can only be selected for the Reader recipe.",
    };
  }

  if (absent) return { ok: true, layoutId: READER_CANONICAL_LAYOUT };

  if (typeof requestedLayoutId !== "string") {
    return {
      ok: false,
      code: READER_LAYOUT_ERROR.NOT_A_STRING,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (requestedLayoutId.length > MAX_LAYOUT_ID_LENGTH || !LAYOUT_ID_SHAPE.test(requestedLayoutId)) {
    return {
      ok: false,
      code: READER_LAYOUT_ERROR.MALFORMED,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (!ALLOWED_LAYOUT_ID_SET.has(requestedLayoutId)) {
    return {
      ok: false,
      code: READER_LAYOUT_ERROR.UNKNOWN,
      message: "The selected layout is not a recognized layout.",
    };
  }
  return { ok: true, layoutId: requestedLayoutId };
}

/**
 * The server-derived runtime-flags contribution for a NEW recipe instance. It
 * mirrors `defaultDesignStudioRuntimeFlagsForRecipeInstance`'s posture exactly:
 * an empty object for every lane that is outside the rule, so merging it is
 * always safe and never invents a namespace.
 */
export function readerLayoutRuntimeFlags({
  archetypeKey,
  recipeKey,
  recipeVersion,
  layoutId,
  instanceStatus,
  isPredefined,
  isSynthetic,
} = {}) {
  if (
    isPredefined === true
    || isSynthetic === true
    || instanceStatus !== "active"
    || !isReaderLayoutIdentity({ archetypeKey, recipeKey, recipeVersion })
    || !isRegisteredReaderLayout(layoutId)
  ) {
    return {};
  }
  return {
    [READER_LAYOUT_FLAG_NAMESPACE]: { [READER_LAYOUT_FLAG_KEY]: layoutId },
  };
}

// Read side. `instance` is a `verse_recipe_instances` row.
export function isActiveReaderLayoutInstance(instance) {
  return !!instance
    && String(instance.status || "") === "active"
    && String(instance.recipe_key || "") === READER_LAYOUT_RECIPE_KEY;
}

/**
 * Fail-closed resolution of the DURABLE value.
 *
 *   not a Reader instance -> null    (the coordinate does not apply)
 *   no stored value       -> canonical Ink Archive (compatibility)
 *   a registered value    -> that value
 *   anything else         -> READER_LAYOUT_UNRECOGNIZED
 *
 * The last case deliberately does NOT fall back to canonical: silently repairing
 * a corrupted durable value would hide the fault. It also deliberately does not
 * echo the stored bytes.
 */
export function resolveReaderLayoutSelection({ instance } = {}) {
  if (!isActiveReaderLayoutInstance(instance)) return null;
  const flags = isPlainObject(instance.runtime_flags) ? instance.runtime_flags : null;
  const scope = flags && isPlainObject(flags[READER_LAYOUT_FLAG_NAMESPACE])
    ? flags[READER_LAYOUT_FLAG_NAMESPACE]
    : null;
  const stored = scope ? scope[READER_LAYOUT_FLAG_KEY] : undefined;
  if (stored === undefined || stored === null || stored === "") return READER_CANONICAL_LAYOUT;
  if (isRegisteredReaderLayout(stored)) return stored;
  return READER_LAYOUT_UNRECOGNIZED;
}

export function projectReaderRecipeStateLayout(instance) {
  const layoutKey = resolveReaderLayoutSelection({ instance });
  return { layoutKey: layoutKey || null };
}
