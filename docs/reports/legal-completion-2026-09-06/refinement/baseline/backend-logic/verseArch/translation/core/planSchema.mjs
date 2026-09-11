// Translation Layer V2 — the typed generation plan (recipe-agnostic).
//
// A plan is the ONLY thing a model is allowed to produce. It is deliberately
// not canonical config, not a builder config, not database rows, not CSS and
// not Design Studio operations: it is a small closed vocabulary of *choices*
// that a deterministic resolver later turns into calls on existing authorities.
//
// This module declares the shape. `planValidator.mjs` enforces it. They are
// split because the shape is data other code legitimately wants to read (the
// planner renders it into a prompt; the route reports it back to the UI) while
// enforcement is a security boundary with one caller.
//
// IDENTITY IS NOT IN THE PLAN. `name`, `slug` and `privacy` come from the human
// and are threaded past the model entirely. A model can never rename a Verse,
// claim an address, or widen who can see it — those fields have no place to
// live in this schema, which is a stronger guarantee than validating them.
//
// V2 DOCTRINE — generation furnishes the room; the user brings the work.
// `content.works[]` and `content.featured` are GONE. A generated Verse arrives
// configured and framed, never authored: no published works, no posts, no
// bodies, nothing that would appear publicly under the owner's real name. What
// remains under `content` is the room's own description of itself plus empty
// containers:
//
//   tagline / description   the space, described
//   identity                display name + a bio describing the space's REMIT —
//                           never a fabricated biography of a person
//   scaffold[]              container NAMES ONLY (topics / series / channels).
//   
// The validator does not merely ignore `works`/`posts`/`messages`/`body` — it
// REJECTS them by name. A model emitting content is a prompt regression, and a
// prompt regression that fails silently is a prompt regression that ships.
//
// Bounds note: every content bound below is the bound the DOWNSTREAM authority
// already enforces, restated here so the validator can fail early with a
// precise, retry-usable message instead of surfacing a 400 from three calls
// later. `tests/translationPlanValidator.mjs` pins each one to its authority,
// so a bound that drifts fails the suite rather than silently diverging.

export const PLAN_VERSION = 1;

// ---------------------------------------------------------------- bounds ---

// `templateCompiler/templates/aesthetic_club.cjs` BUILDER_CONFIG_SCHEMA. Every
// creatable recipe compiles through that one template, so these bounds are a
// PLATFORM fact rather than a recipe choice, and they belong in core.
export const IDENTITY_BOUNDS = Object.freeze({
  name: 40,
  slug: 40,
  slugPattern: /^[a-z0-9-]+$/,
  tagline: 100,
  description: 300,
});

// NOTE: the FRAMING and SCAFFOLD bounds are NOT here. They are per-recipe and
// live on each adapter's own choice space (`choiceSpace.bounds`), pinned by test
// to that recipe's own metadata authority. The V1 recon found per-coordinate
// font allowlists differing inside a single recipe; assuming content bounds
// match across recipes would be reckless. `tests/translationCoreIsolation.mjs`
// fails if a recipe bound ever reappears in this directory.

// The human's own input. Long enough for a real brief, short enough that a
// pasted document is refused rather than silently truncated into a prompt.
export const DESCRIPTION_INPUT_MAX = 1000;

// ------------------------------------------------------------ key shapes ---

// Every level's exact key set. The validator rejects anything not named here —
// it never ignores an unknown key, because `builderSurface` preserves whatever
// reaches the compiler into canonical config, so an ignored key is a stored key.
export const PLAN_KEYS = Object.freeze({
  root: Object.freeze(["planVersion", "contractBinding", "structure", "presentation", "content"]),
  contractBinding: Object.freeze(["recipe", "contractHash"]),
  structure: Object.freeze(["layoutId", "tone", "heroPalette"]),
  presentation: Object.freeze(["presetKey", "overrides"]),
  override: Object.freeze(["surfaceKey", "propertyKey", "value"]),
  content: Object.freeze(["tagline", "description", "identity", "scaffold"]),
  identity: Object.freeze(["displayName", "bio"]),
  scaffold: Object.freeze(["label", "key"]),
});

// Keys that mean "the model tried to author content". Rejected BY NAME, at any
// depth, before anything else is judged — so the failure reads "you produced
// content, which is prohibited" rather than an incidental unknown-key error at
// one nesting level. `body` is included because it is the field a work, a post
// and a message all carry, whatever the surrounding key is called.
export const FORBIDDEN_CONTENT_KEYS = Object.freeze([
  "works", "work", "posts", "post", "messages", "message",
  "entries", "articles", "essays", "items",
  "body", "featured", "excerpt",
]);

// Keys a plan MUST carry. Everything else in PLAN_KEYS is optional.
export const REQUIRED_KEYS = Object.freeze({
  root: Object.freeze(["planVersion", "contractBinding", "structure", "presentation", "content"]),
  contractBinding: Object.freeze(["recipe", "contractHash"]),
  structure: Object.freeze(["layoutId", "tone", "heroPalette"]),
  presentation: Object.freeze(["presetKey"]),
  override: Object.freeze(["surfaceKey", "propertyKey", "value"]),
  content: Object.freeze(["tagline", "description", "identity", "scaffold"]),
  identity: Object.freeze(["displayName", "bio"]),
  scaffold: Object.freeze(["label"]),
});

// A plan may not restate the whole preset; overrides are accents on top of it.
export const MAX_OVERRIDES = 6;

// ---------------------------------------------------------- error vocabulary --

export const PLAN_ERROR = Object.freeze({
  NOT_AN_OBJECT: "plan_not_an_object",
  UNKNOWN_KEY: "plan_unknown_key",
  MISSING_KEY: "plan_missing_key",
  WRONG_TYPE: "plan_wrong_type",
  WRONG_PLAN_VERSION: "plan_wrong_version",
  WRONG_RECIPE: "plan_wrong_recipe",
  CONTRACT_HASH_MISMATCH: "plan_contract_hash_mismatch",
  UNKNOWN_LAYOUT: "plan_unknown_layout",
  UNKNOWN_PRESET: "plan_unknown_preset",
  UNKNOWN_TONE: "plan_unknown_tone",
  UNKNOWN_HERO_PALETTE: "plan_unknown_hero_palette",
  UNKNOWN_COORDINATE: "plan_unknown_coordinate",
  DUPLICATE_OVERRIDE: "plan_duplicate_override",
  TOO_MANY_OVERRIDES: "plan_too_many_overrides",
  VALUE_OUT_OF_BOUNDS: "plan_value_out_of_bounds",
  STRING_TOO_LONG: "plan_string_too_long",
  STRING_TOO_SHORT: "plan_string_too_short",
  STRING_EMPTY: "plan_string_empty",
  CONTROL_CHARACTERS: "plan_control_characters",
  SCAFFOLD_COUNT: "plan_scaffold_count",
  DUPLICATE_SCAFFOLD: "plan_duplicate_scaffold",
  // V2 doctrine. Distinct from UNKNOWN_KEY so a content regression is
  // unmistakable in a log, a retry prompt and a test.
  CONTENT_FORBIDDEN: "plan_content_forbidden",
});

/**
 * A structured, machine-readable failure. The planner appends these verbatim to
 * its retry prompt, so `detail` is written to be read by a model as much as by
 * a human: it says what was wrong AND what would have been acceptable.
 */
export function planError(path, code, detail) {
  return Object.freeze({ path, code, detail });
}
