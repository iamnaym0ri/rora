import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ARCHETYPE_DEFINITIONS } = require("../templateCompiler/diversityCatalog.cjs");

export const OPERATIONAL_EVENT_FAMILY = Object.freeze({
  ACTIVITY: "activity",
  ENTITY: "entity",
  HEALTH: "health",
  COMMAND: "command",
  // PHASE 5b. Added by the reviewed migration
  // 2026-08-19_command_panel_content_events.sql, which widened this table's
  // event_family CHECK. Phase 3 made extending the families a reviewed step
  // rather than allowing arbitrary domain reuse, and this is that review.
  CONTENT: "content",
});

export const OPERATIONAL_EVENT_NAME = Object.freeze({
  ACTIVITY_REQUEST: "activity.request",
  ENTITY_SNAPSHOT: "entity.snapshot",
  HEALTH_WRITE: "health.write",
  HEALTH_READ: "health.read",
  HEALTH_DEPENDENCY: "health.dependency",
  COMMAND_RESULT: "command.result",
  CONTENT_CREATED: "content.created",
  CONTENT_UPDATED: "content.updated",
  CONTENT_REMOVED: "content.removed",
});

// PHASE 5b — the content kinds that may be observed.
// PHASE 5b.1 — WIDENED, because the reason for the original bound is gone.
//
// 5b restricted this to post/message/resource because the live
// `verse_moderation_reports_target_type_check` admitted only six target types,
// so an event for a hearth drop would have produced a finding the canonical
// writer rejected at INSERT — the declared-but-unsupplied defect Phase 2 made a
// build failure. `2026-08-20_moderation_plane_hardening.sql` widened that CHECK
// (and the request schema, and `target_present`), so the restriction goes with
// the reason for it.
//
// THE RULE IS "IF THERE IS DATA TO EMIT, EMIT IT", AND THAT IS A JUDGEMENT PER
// KIND — does this row carry USER-AUTHORED CONTENT a classifier could evaluate,
// or is it structural? Emitting an item that can only ever come back clean adds
// a resolve, a classify and a cursor step per occurrence for no possible
// finding, which is the same defect in the opposite direction.
//
//   post                          text + media                    → EMIT
//   message                       text + media                    → EMIT
//   resource                      title/description + file/link   → EMIT
//   prompt                        `text` — host-authored prompt   → EMIT
//   prompt_response               `value` — member's answer       → EMIT
//   hearth_drop                   `body` + `url` — member-authored → EMIT
//   presence_trace                `note` — member-authored, and
//                                 NULLABLE; the emitter skips a
//                                 trace with no note, because a
//                                 bare marker has nothing to read → EMIT (conditionally)
//   cadence                       `name` + `prompt_template_text` —
//                                 host-authored ritual text. The
//                                 brief calls a cadence "a
//                                 schedule"; the row disagrees, and
//                                 `verseModerationService` already
//                                 moderates it as host text        → EMIT
//   open_hours_featured_response  a POINTER at a prompt_response
//                                 that is already covered, plus a
//                                 curator `note`. Reviewing it
//                                 would double-review the wrapped
//                                 answer                            → SKIP, reportable by a human
//
// The skipped kind stays a valid REPORT target — a human can report the
// spotlight itself — it simply is not independently observed.
export const CONTENT_KIND = Object.freeze({
  POST: "post",
  MESSAGE: "message",
  RESOURCE: "resource",
  PROMPT: "prompt",
  PROMPT_RESPONSE: "prompt_response",
  PRESENCE_TRACE: "presence_trace",
  HEARTH_DROP: "hearth_drop",
  CADENCE: "cadence",
});

export const CONTENT_KIND_KEYS = Object.freeze(Object.values(CONTENT_KIND).slice().sort());

export const CONTENT_CHANGE = Object.freeze({
  CREATED: "created",
  UPDATED: "updated",
  REMOVED: "removed",
});

const CONTENT_EVENT_NAME_FOR_CHANGE = Object.freeze({
  [CONTENT_CHANGE.CREATED]: OPERATIONAL_EVENT_NAME.CONTENT_CREATED,
  [CONTENT_CHANGE.UPDATED]: OPERATIONAL_EVENT_NAME.CONTENT_UPDATED,
  [CONTENT_CHANGE.REMOVED]: OPERATIONAL_EVENT_NAME.CONTENT_REMOVED,
});

export function isKnownContentKind(kind) {
  return CONTENT_KIND_KEYS.includes(String(kind || ""));
}

export function contentEventNameFor(change) {
  return CONTENT_EVENT_NAME_FOR_CHANGE[String(change || "")] || null;
}

export const OPERATIONAL_TARGET_TYPE = Object.freeze({
  VERSE: "verse",
  COUNTABLE_ENTITY: "countable_entity",
  HEALTH_SIGNAL: "health_signal",
  COMMAND: "command",
  PLATFORM_METRIC: "platform_metric",
});

// ─── PHASE 5c — ANALYTICS COORDINATES ───────────────────────────────────────
//
// A rollup row is identified by a metric AND a coordinate. The coordinate is a
// pair — the DIMENSION it is sliced by, and the VALUE within that dimension.
//
//   ('verse', 'all')      the whole Verse. This is what every Phase 3 and 4
//                         writer already meant, and the column DEFAULTs
//                         preserve it, so nothing that existed before this
//                         phase changes meaning.
//   ('channel', '35')     one channel's share.
//   ('channel', 'none')   the part of the Verse with NO value in this
//                         dimension. Measured: 60% of live chat messages carry
//                         a room and no channel. Without this value the slices
//                         do not sum to the Verse total, and an owner reading
//                         "42 messages" above seven slices adding to 16 is
//                         right to think the panel is broken.
//
// `all` is reserved by a database CHECK — `(kind = 'verse') = (key = 'all')` —
// so a dimension can never claim it. `none` is reserved HERE, because it is a
// legal value of a real dimension and only the producer can know not to emit it
// as a natural one.
export const COORDINATE = Object.freeze({
  VERSE_KIND: "verse",
  ALL_KEY: "all",
  NONE_KEY: "none",
});

/** The unsliced coordinate. Every writer that does not slice uses exactly this. */
export const VERSE_COORDINATE = Object.freeze({
  coordinateKind: COORDINATE.VERSE_KIND,
  coordinateKey: COORDINATE.ALL_KEY,
});

export const COORDINATE_KIND_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
export const COORDINATE_KEY_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,79}$/;

export function isVerseCoordinate(coordinate) {
  return String(coordinate?.coordinateKind || "") === COORDINATE.VERSE_KIND
    && String(coordinate?.coordinateKey || "") === COORDINATE.ALL_KEY;
}

/**
 * Normalize a coordinate pair, or return the unsliced one.
 *
 * Total: it never throws and never returns a half-written pair. A malformed or
 * partially-supplied coordinate degrades to the whole-Verse row rather than
 * being stored wrong, because a WRONG slice is worse than a missing one — the
 * Verse-wide total, which is what Phase 4 renders today, stays correct either
 * way.
 */
export function normalizeCoordinate(input) {
  const kind = String(input?.coordinateKind ?? input?.coordinate_kind ?? "").trim();
  const key = String(input?.coordinateKey ?? input?.coordinate_key ?? "").trim();
  if (!kind && !key) return VERSE_COORDINATE;
  if (kind === COORDINATE.VERSE_KIND || key === COORDINATE.ALL_KEY) return VERSE_COORDINATE;
  if (!COORDINATE_KIND_PATTERN.test(kind) || !COORDINATE_KEY_PATTERN.test(key)) return VERSE_COORDINATE;
  return Object.freeze({ coordinateKind: kind, coordinateKey: key });
}

export const OPERATIONAL_OUTCOME_CLASS = Object.freeze({
  SUCCESS: "success",
  FAILURE: "failure",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
  NEUTRAL: "neutral",
});

export const COMMAND_RESULT_OUTCOMES = Object.freeze([
  "completed",
  "partially_applied",
  "failed",
  "unavailable",
  "cancelled",
  "accepted",
]);

export const OPERATIONAL_OUTCOMES = Object.freeze([
  "observed",
  "succeeded",
  "failed",
  "degraded",
  "available",
  "unavailable",
  ...COMMAND_RESULT_OUTCOMES,
]);

const OUTCOME_CLASS = new Map([
  ["observed", OPERATIONAL_OUTCOME_CLASS.NEUTRAL],
  ["succeeded", OPERATIONAL_OUTCOME_CLASS.SUCCESS],
  ["completed", OPERATIONAL_OUTCOME_CLASS.SUCCESS],
  ["accepted", OPERATIONAL_OUTCOME_CLASS.NEUTRAL],
  ["cancelled", OPERATIONAL_OUTCOME_CLASS.NEUTRAL],
  ["available", OPERATIONAL_OUTCOME_CLASS.SUCCESS],
  ["failed", OPERATIONAL_OUTCOME_CLASS.FAILURE],
  ["partially_applied", OPERATIONAL_OUTCOME_CLASS.DEGRADED],
  ["degraded", OPERATIONAL_OUTCOME_CLASS.DEGRADED],
  ["unavailable", OPERATIONAL_OUTCOME_CLASS.UNAVAILABLE],
]);

function freezeRecipeVocabulary(recipeKey, capabilities) {
  const countableEntities = (capabilities?.countableEntities || []).map((entity) => Object.freeze({
    key: String(entity.key),
    singularLabel: String(entity.singularLabel),
    pluralLabel: String(entity.pluralLabel),
  }));
  const healthSignals = (capabilities?.healthSignals || []).map((signal) => Object.freeze({
    key: String(signal.key),
    label: String(signal.label),
    kind: String(signal.kind),
  }));
  // PHASE 5c. A declaration that cannot be stored is worse than none, so the
  // format the database enforces is enforced here too, at import time, where it
  // fails loudly instead of at the first write of a Verse nobody is watching.
  // Same posture as `designStudioDefaultBindingPolicy`, which fails the process
  // at boot rather than silently producing an unbound Verse.
  const metricDimensions = (capabilities?.metricDimensions || []).map((dimension) => {
    const key = String(dimension.key);
    if (!COORDINATE_KIND_PATTERN.test(key)) {
      throw new Error(`Invalid metric dimension key for ${recipeKey}: ${key}`);
    }
    if (key === COORDINATE.VERSE_KIND) {
      throw new Error(`Metric dimension for ${recipeKey} may not use the reserved kind '${COORDINATE.VERSE_KIND}'`);
    }
    const appliesTo = Object.freeze([...new Set((dimension.appliesTo || []).map(String))].sort());
    if (appliesTo.length === 0) {
      throw new Error(`Metric dimension ${recipeKey}.${key} applies to no metric`);
    }
    return Object.freeze({ key, label: String(dimension.label), appliesTo });
  });
  const seen = new Set();
  for (const dimension of metricDimensions) {
    if (seen.has(dimension.key)) throw new Error(`Duplicate metric dimension ${recipeKey}.${dimension.key}`);
    seen.add(dimension.key);
  }
  // One metric declares at most one dimension. Two would make a row's identity
  // ambiguous — is ('channel','35') a slice of the topic rows or of the whole? —
  // and the primary key holds one pair, not a set.
  const byMetric = new Map();
  for (const dimension of metricDimensions) {
    for (const metricKey of dimension.appliesTo) {
      if (byMetric.has(metricKey)) {
        throw new Error(`Metric ${recipeKey}.${metricKey} declares two dimensions`);
      }
      byMetric.set(metricKey, dimension);
    }
  }
  return Object.freeze({
    recipeKey,
    countableEntities: Object.freeze(countableEntities),
    healthSignals: Object.freeze(healthSignals),
    metricDimensions: Object.freeze(metricDimensions),
    dimensionByMetric: byMetric,
  });
}

function buildRecipeVocabulary() {
  const out = new Map();
  for (const archetype of Object.values(ARCHETYPE_DEFINITIONS || {})) {
    for (const [recipeKey, recipe] of Object.entries(archetype?.recipes || {})) {
      if (out.has(recipeKey)) throw new Error(`Duplicate recipe telemetry vocabulary: ${recipeKey}`);
      out.set(recipeKey, freezeRecipeVocabulary(recipeKey, recipe?.commandPanelCapabilities));
    }
  }
  return out;
}

const RECIPE_VOCABULARY = buildRecipeVocabulary();

// Route ownership is data, not a recipe branch. It limits request observation
// to runtime paths that can honestly say something about a recipe health
// signal; admin/config traffic is deliberately excluded.
const RUNTIME_PATH_MARKERS = Object.freeze({
  channel_hub: Object.freeze(["/rooms", "/channels", "/chat", "/wall", "/dock", "/members", "/profile"]),
  // VERSE-B6S2 DIAG-01: a Reader or Showcase work is first published through
  // `/verses/aesthetic/posts/create`, which the Reader and Showcase write
  // patterns below already name. Without the marker the observer dropped those
  // requests as `not_recipe_runtime` before the pattern was ever consulted, so
  // a first publication never counted as "Publishing work".
  reader: Object.freeze(["/reader", "/aesthetic/posts"]),
  showcase_wall: Object.freeze(["/showcase", "/aesthetic/posts"]),
  hearth: Object.freeze(["/hearth", "/prompts", "/prompt-responses"]),
  open_hours: Object.freeze(["/open-hours"]),
  discovery_loop: Object.freeze(["/feed", "/posts", "/aesthetic/posts"]),
  collection_atlas: Object.freeze(["/feed", "/posts", "/aesthetic/posts"]),
});

const SHARED_RUNTIME_MARKERS = Object.freeze(["/resources", "/resource-packs", "/resource-imports"]);

// Health declarations are semantically narrower than "some request happened in
// this recipe." These path patterns keep a room edit from becoming a successful
// message write, or a profile update from becoming a publication write. Method
// selection remains in the observer; this registry answers only ownership.
const HEALTH_PATH_PATTERNS = Object.freeze({
  channel_hub: Object.freeze({
    write: Object.freeze([/\/channel-hub\/messages\/send$/, /\/chat\/send$/]),
    read: Object.freeze([/\/channel-hub\//, /\/rooms(?:\/|$)/, /\/channels(?:\/|$)/, /\/chat(?:\/|$)/]),
    dependency: Object.freeze([/\/channel-hub\//, /\/chat(?:\/|$)/, /\/channels(?:\/|$)/]),
  }),
  reader: Object.freeze({
    write: Object.freeze([/\/reader\/works(?:\/[^/]+(?:\/(?:feature|archive|restore))?)?$/, /\/aesthetic\/posts\/(?:create|update)$/]),
    read: Object.freeze([/\/reader\/(?:runtime|works)(?:\/|$)/]),
    dependency: Object.freeze([/\/resources(?:\/|$)/, /\/reader\/.*(?:media|image|reference)/]),
  }),
  showcase_wall: Object.freeze({
    write: Object.freeze([
      /\/showcase\/works(?:\/[^/]+(?:\/feature)?)?$/,
      /\/showcase\/media(?:\/[^/]+)?$/,
      /\/aesthetic\/posts\/(?:create|update)$/,
    ]),
    read: Object.freeze([/\/showcase\/(?:runtime|works)(?:\/|$)/]),
    dependency: Object.freeze([/\/resources(?:\/|$)/, /\/showcase\/.*(?:media|image)/]),
  }),
  hearth: Object.freeze({
    write: Object.freeze([/\/prompts(?:$|\/accept-suggested$|\/[^/]+(?:\/(?:close|archive))?$)/]),
    read: Object.freeze([/\/hearth\/(?:lounge|traces)(?:\/|$)/]),
    dependency: Object.freeze([/\/hearth(?:\/|$)/]),
  }),
  open_hours: Object.freeze({
    write: Object.freeze([/\/open-hours\/cadences(?:\/|$)/]),
    read: Object.freeze([/\/open-hours\/(?:today|this-week|live|archive|responses)(?:\/|$)/]),
    dependency: Object.freeze([/\/open-hours(?:\/|$)/]),
  }),
  discovery_loop: Object.freeze({
    write: Object.freeze([/\/aesthetic\/posts\/(?:create|update)$/]),
    read: Object.freeze([/\/feed(?:\/|$)/]),
    dependency: Object.freeze([/\/resources(?:\/|$)/, /\/feed(?:\/|$)/]),
  }),
  collection_atlas: Object.freeze({
    write: Object.freeze([/\/aesthetic\/posts\/(?:create|update)$/]),
    read: Object.freeze([/\/feed(?:\/|$)/, /\/resources(?:\/|$)/]),
    dependency: Object.freeze([/\/resources(?:\/|$)/]),
  }),
});

export function listRecipeTelemetryVocabularies() {
  return Array.from(RECIPE_VOCABULARY.values());
}

export function getRecipeTelemetryVocabulary(recipeKey) {
  return RECIPE_VOCABULARY.get(String(recipeKey || "")) || null;
}

export function getDeclaredHealthSignal(recipeKey, kind) {
  const vocabulary = getRecipeTelemetryVocabulary(recipeKey);
  return vocabulary?.healthSignals.find((signal) => signal.kind === kind) || null;
}

export function isDeclaredCountableEntity(recipeKey, entityKey) {
  const vocabulary = getRecipeTelemetryVocabulary(recipeKey);
  return vocabulary?.countableEntities.some((entity) => entity.key === entityKey) === true;
}

export function isDeclaredHealthSignal(recipeKey, signalKey, kind = null) {
  const vocabulary = getRecipeTelemetryVocabulary(recipeKey);
  return vocabulary?.healthSignals.some((signal) => (
    signal.key === signalKey && (kind == null || signal.kind === kind)
  )) === true;
}

// ─── PHASE 5c — the declared-dimension gate ─────────────────────────────────
// These are the exact analogue of `isDeclaredCountableEntity` and
// `isDeclaredHealthSignal`, and they exist for the same reason: the vocabulary
// is DATA from the catalog, so nothing in the runtime ever names a dimension.
// A recipe that declares none answers `null` and `false` to everything here,
// which is what makes `not_applicable` fall out rather than being special-cased.

export function listRecipeMetricDimensions(recipeKey) {
  return getRecipeTelemetryVocabulary(recipeKey)?.metricDimensions || [];
}

export function isDeclaredDimension(recipeKey, dimensionKey) {
  return listRecipeMetricDimensions(recipeKey).some((d) => d.key === String(dimensionKey || ""));
}

/** The dimension a metric is sliced by, or `null` if it declares none. */
export function dimensionForMetric(recipeKey, metricKey) {
  return getRecipeTelemetryVocabulary(recipeKey)?.dimensionByMetric.get(String(metricKey || "")) || null;
}

/** The dimension a HEALTH SIGNAL is sliced by. Health metric keys are `health.<signalKey>`. */
export function dimensionForHealthSignal(recipeKey, signalKey) {
  return dimensionForMetric(recipeKey, `health.${signalKey}`);
}

/**
 * Is this coordinate one the recipe actually declared for this metric?
 *
 * Fail-closed in the same shape Phase 3 uses everywhere else: an undeclared
 * coordinate is not stored. The difference from Phase 3's other gates is what
 * happens NEXT — an undeclared health signal rejects the whole event, while an
 * undeclared coordinate degrades the event to the whole-Verse row. A wrong
 * slice is worse than a missing one, and the Verse-wide number stays right
 * either way.
 */
export function isDeclaredCoordinate(recipeKey, metricKey, coordinate) {
  if (isVerseCoordinate(coordinate)) return true;
  const dimension = dimensionForMetric(recipeKey, metricKey);
  if (!dimension) return false;
  return dimension.key === String(coordinate?.coordinateKind || "");
}

export function outcomeClassFor(outcome) {
  return OUTCOME_CLASS.get(String(outcome || "")) || null;
}

export function isKnownOperationalEventName(eventName) {
  return Object.values(OPERATIONAL_EVENT_NAME).includes(String(eventName || ""));
}

export function isKnownOperationalOutcome(outcome) {
  return OPERATIONAL_OUTCOMES.includes(String(outcome || ""));
}

export function isRecipeRuntimePath(recipeKey, pathname) {
  const path = String(pathname || "").toLowerCase();
  if (!path || path.includes("/operational-telemetry")) return false;
  const markers = RUNTIME_PATH_MARKERS[String(recipeKey || "")] || [];
  return [...markers, ...SHARED_RUNTIME_MARKERS].some((marker) => path.includes(marker));
}

export function isRecipeHealthPath(recipeKey, kind, pathname) {
  const patterns = HEALTH_PATH_PATTERNS[String(recipeKey || "")]?.[String(kind || "")] || [];
  const path = String(pathname || "").toLowerCase();
  return patterns.some((pattern) => pattern.test(path));
}
