// COMMAND PANEL V2 — Phase 5a. The service outlet contract.
//
// A Verse exposes a fixed connection point. A service attaches to it, asks for
// the class of data it needs, computes, and hands results back. The service
// does not know what recipe it is drawing from; it knows the shape of what
// comes out of the tap.
//
// THIS MODULE IS PURE. No database, no IO, no logger, no clock of its own — a
// clock is always passed in. Every decision the outlet makes is a function of
// (binding, tap, class descriptor, now), so the whole of it is executable in a
// plain `node` test with no fixture approximating a store. The precedent is
// `designStudio/designStudioBindingLifecycle.js`, which keeps its grammar pure
// for the same reason, and `authority/verseAuthority.js`, which keeps the whole
// permission model pure so client and server can both execute it.
//
// WHAT THIS IS NOT. It is not a permission model for people. Phase 1's
// `verse.<domain>.<verb>` capabilities answer "may this ACTOR do this"; the
// tap decision here answers "may this SERVICE read this class", which has no
// actor, no membership and no role. They are two axes that differ by subject —
// the same distinction Phase 1 drew between its capabilities and
// `verseCapabilityGate`'s data-path keys — and `serviceBindingContract.mjs`
// asserts the two key sets are disjoint in both directions.

import { VALUE_STATE } from "../../roraArch/contracts/valueState.js";

// ─── 1. The outlet schema version ───────────────────────────────────────────
// A service declares the outlet contract it was written against. A mismatch is
// refused at BIND time rather than discovered on a pull. This is the honest
// analogue of Design Studio's `contractHash`: a live service has no frozen
// artifact to hash, but the boundary it consumes does have a version.

export const OUTLET_SCHEMA_VERSION = 1;

// ─── 2. Data classes ────────────────────────────────────────────────────────
// The hydrant is typed: a service asks for the class it needs and the hydrant
// decides whether that service may have it. Access is PER CLASS, not
// all-or-nothing, and that is a security property rather than a convention.
//
// The split between these two is exactly that property. `entity` and `health`
// observations say how a Verse is doing; `activity` and `command` say which
// person did what and when. A service that needs the first has no business
// holding the second, and `carriesActorIdentity` is what makes the difference
// enforceable instead of trusted — the producer for a class that declares
// `false` strips actor coordinates before they leave the store.
//
// The set is DATA. A third class is a registration plus a producer, never a
// migration.
//
// PHASE 5b ADDS `content`, and it is the proof of that claim: registering it
// took a producer mapping and this descriptor. The migration alongside it was
// for the PRODUCER — Phase 3's `event_family` CHECK had to admit a content
// family before anything could emit one — not for the class registry.

export const DATA_CLASS = Object.freeze({
  OPERATIONS: "operations",
  ACTIVITY: "activity",
  CONTENT: "content",
  // PHASE 5c. The third proof that a class is a registration: `content` needed
  // a descriptor, a producer mapping and one vocabulary entry, plus a migration
  // for its PRODUCER. This one needs a descriptor and a producer and NO
  // MIGRATION AT ALL — its producer already exists and already retains longer.
  ROLLUPS: "rollups",
});

const DAY_MS = 24 * 60 * 60 * 1000;

// A class can never promise more replay than its producer retains.
// `verse_operational_events` hard-deletes at 90 days (Phase 3 §G).
const OPERATIONAL_EVENT_RETENTION_MS = 90 * DAY_MS;

// PHASE 5c. `verse_operational_rollups` retains 400 days at `hour` grain and
// 1,095 at `day`. The `rollups` class serves BOTH, so it may promise only the
// shorter — the same rule, applied to a producer with two retentions instead of
// one. Day rows older than this still exist and are still served; the class
// simply will not replay a cursor from further back than it can guarantee.
const OPERATIONAL_ROLLUP_HOURLY_RETENTION_MS = 400 * DAY_MS;

// PHASE 5c/5d. A bucket is servable once it is CLOSED, and one cursor over
// `hour` and `day` grains must wait for the widest one, so the `rollups` class
// serves nothing younger than a day. It is DECLARED here so a consumer reads
// "how old is the newest thing I can be served" from the contract rather than
// discovering it from a producer constant (5d derives "the last complete day"
// from it, and a consumer that guessed would build a baseline on a half-day).
const CLOSED_BUCKET_SETTLE_MS = DAY_MS;

export const DATA_CLASS_DESCRIPTORS = Object.freeze({
  [DATA_CLASS.OPERATIONS]: Object.freeze({
    key: DATA_CLASS.OPERATIONS,
    label: "Operational observations",
    summary: "Entity counts and read/write/dependency health for this Verse.",
    carriesActorIdentity: false,
    ordered: true,
    replayWindowMs: OPERATIONAL_EVENT_RETENTION_MS,
    defaultMaxBatch: 500,
    defaultMinPullIntervalMs: 10_000,
  }),
  [DATA_CLASS.ACTIVITY]: Object.freeze({
    key: DATA_CLASS.ACTIVITY,
    label: "Member activity",
    summary: "Requests and command outcomes, attributed to the member who caused them.",
    carriesActorIdentity: true,
    ordered: true,
    replayWindowMs: OPERATIONAL_EVENT_RETENTION_MS,
    defaultMaxBatch: 500,
    defaultMinPullIntervalMs: 10_000,
  }),

  // PHASE 5b. Content lifecycle: a post, a message or a resource was created,
  // changed or removed.
  //
  // WHY IT CARRIES ACTOR IDENTITY, decided rather than inherited. This is a
  // stronger privacy claim than either shipped class makes and it is made on
  // purpose: a moderation finding has to name who published the thing, because
  // `verse_moderation_reports.reported_user_id` is what makes a finding
  // actionable — an owner cannot act on an author they cannot identify. The
  // claim is also NARROWER than `activity`'s: `activity` is a per-request trace
  // of everything every member does, while this is the author of one published
  // item, which the owner and moderators can already see on the item itself.
  // Being a separate class is what keeps that bounded — a service granted
  // `content` does not thereby hold a request trace.
  //
  // AN EVENT CARRIES A REFERENCE, NOT A SNAPSHOT. See §4.1 of the phase report:
  // Phase 3 states its metadata column never stores user content, and a
  // snapshot would make a telemetry table a second content store with 90-day
  // retention that no deletion path reaches.
  //
  // Batch and interval are TIGHTER than the other two classes. A consumer of
  // this class does per-item work — it resolves each item and classifies it —
  // so a 500-row batch would be a 500-item workload behind one pull.
  [DATA_CLASS.CONTENT]: Object.freeze({
    key: DATA_CLASS.CONTENT,
    label: "Content lifecycle",
    summary: "Posts, messages and resources as they are published, changed and removed.",
    carriesActorIdentity: true,
    ordered: true,
    replayWindowMs: OPERATIONAL_EVENT_RETENTION_MS,
    defaultMaxBatch: 100,
    defaultMinPullIntervalMs: 10_000,
  }),

  // PHASE 5c. Computed history — what the panel already folded, served to a
  // service that needs longer than ninety days.
  //
  // WHY IT EXISTS. Both event classes read `verse_operational_events` and
  // therefore inherit its 90-day retention, and a class may never promise more
  // than its producer retains. A service that wants a year of history cannot get
  // it from an event class and can get it trivially from this one. 5a §G4 called
  // this the single most valuable extension the design admits.
  //
  // IT CARRIES NO ACTOR, and that is a property of the data rather than a
  // policy: a rollup IS an aggregate. `unique_actors` is a COUNT — it says how
  // many distinct people, never which. This class is therefore closer to
  // `operations` than to `activity`, and there is nothing here to strip because
  // there was never anything to strip.
  //
  // A DIFFERENT PRODUCER, WITH A DIFFERENT ORDERING PROBLEM. The event classes
  // ride `event_seq`, a monotonic identity column on an append-only log.
  // `verse_operational_rollups` is UPSERT-IN-PLACE and has no such column — the
  // same hazard 5a §G3 raised for `rora_posts`. The answer is that only CLOSED
  // buckets are served: a bucket whose window has passed can never be rewritten,
  // because no code path supplies a past `created_at`, so every event lands in
  // the current hour. `current` rows are never final and are never served at
  // all. That makes `(bucket_start, metric_key, coordinate_kind, coordinate_key)`
  // a total order over immutable rows, which is what a cursor needs.
  //
  // BATCH IS 500, not `content`'s 100: a consumer of this class reads a number.
  // There is no per-item resolve-and-classify behind a pull.
  [DATA_CLASS.ROLLUPS]: Object.freeze({
    key: DATA_CLASS.ROLLUPS,
    label: "Computed history",
    summary: "Closed hourly and daily aggregates for this Verse, reaching further back than raw events.",
    carriesActorIdentity: false,
    ordered: true,
    replayWindowMs: OPERATIONAL_ROLLUP_HOURLY_RETENTION_MS,
    defaultMaxBatch: 500,
    defaultMinPullIntervalMs: 10_000,
    // The event classes position on a sequence; this one positions on a bucket.
    // Named in the descriptor so a consumer reads the shape from the contract
    // rather than discovering it from a served item.
    positionKind: "bucket",
    settleMs: CLOSED_BUCKET_SETTLE_MS,
  }),
});

export const DATA_CLASS_KEYS = Object.freeze(Object.keys(DATA_CLASS_DESCRIPTORS).sort());

export function isKnownDataClass(key) {
  return Object.prototype.hasOwnProperty.call(DATA_CLASS_DESCRIPTORS, String(key || ""));
}

export function dataClassDescriptor(key) {
  return DATA_CLASS_DESCRIPTORS[String(key || "")] || null;
}

// ─── 3. Binding lifecycle ───────────────────────────────────────────────────
// Three stored states plus absent. Design Studio's `sealed` and `suspended` do
// not generalize: `sealed` carries a certification reference and a release
// reference, which are release-engineering facts about a frozen design
// artifact, and `suspended` exists with one forced reason category,
// `operator_emergency`. A pause needs neither.
//
// `paused` is revocation that can be undone — the tap refuses and the cursor is
// kept. `detached` keeps the row so results stay attributable and the panel can
// say honestly that a value was produced by a service no longer attached; its
// cursors are cleared, so re-attaching starts fresh rather than resuming across
// an unbounded gap.
//
// "Connected but not yet caught up", "connected and current", "disconnected
// with a resumable cursor" and "disconnected past the replay window" are NOT
// states here. Each of them changes with no actor performing anything — a
// current service becomes lagging because time passed — so none of them can be
// a transition, and storing them would need a writer on a clock. They are
// derived by `deriveTapHealth` from a stored timestamp and a declared window.

export const BINDING_STATE = Object.freeze({
  ACTIVE: "active",
  PAUSED: "paused",
  DETACHED: "detached",
});

export const BINDING_STATE_KEYS = Object.freeze(Object.values(BINDING_STATE).slice().sort());

export const ATTACHMENT_MODE = Object.freeze({
  OWNER: "owner",
  PLATFORM: "platform",
});

// Owner-facing placement is declaration data for the same reason labels and
// summaries are: the shared panel must never identify a service by key just to
// decide where it belongs. These are platform sections, not service kinds.
export const SERVICE_PANEL_SECTION = Object.freeze({
  ANALYTICS: "analytics",
  MODERATION: "moderation",
});

export const SERVICE_PANEL_SECTION_KEYS = Object.freeze(
  Object.values(SERVICE_PANEL_SECTION).slice().sort(),
);

export const BINDING_ACTION = Object.freeze({
  ATTACH: "attach",
  PAUSE: "pause",
  RESUME: "resume",
  DETACH: "detach",
  RESET_TAP: "reset_tap",
});

// ─── 4. Refusals ────────────────────────────────────────────────────────────
// Every refusal is named. A pull that cannot proceed says which of these it is;
// nothing returns an empty batch to mean "you may not".

export const OUTLET_REFUSAL = Object.freeze({
  UNKNOWN_SERVICE: "unknown_service",
  NOT_ATTACHED: "not_attached",
  BINDING_PAUSED: "binding_paused",
  BINDING_DETACHED: "binding_detached",
  UNKNOWN_CLASS: "unknown_class",
  CLASS_NOT_GRANTED: "class_not_granted",
  OUTLET_SCHEMA_MISMATCH: "outlet_schema_mismatch",
  REQUIRED_CLASS_NOT_GRANTED: "required_class_not_granted",
  PLATFORM_MANAGED: "platform_managed",
  OWNER_MANAGED: "owner_managed",
  INVALID_TRANSITION: "invalid_transition",
  UNDECLARED_RESULT: "undeclared_result",
  INVALID_RESULT: "invalid_result",
  ACK_OUT_OF_RANGE: "acknowledgement_out_of_range",
  ACK_BACKWARD: "acknowledgement_moves_backward",
  NOTHING_SERVED: "nothing_served",
  GAP_UNACKNOWLEDGED: "gap_unacknowledged",
});

export const PULL_STATE = Object.freeze({
  READY: "ready",
  EMPTY: "empty",
  THROTTLED: "throttled",
  GAP: "gap",
  REFUSED: "refused",
});

export const TAP_OUTCOME = Object.freeze({
  SERVED: "served",
  EMPTY: "empty",
  THROTTLED: "throttled",
  GAP: "gap",
  REFUSED: "refused",
});

export const RESULT_OUTCOME = Object.freeze({
  OK: "ok",
  FAILED: "failed",
});

// ─── 5. Results ─────────────────────────────────────────────────────────────
// The return path. `kind` is EXACTLY Phase 3's four `metric_kind` values, so the
// panel's existing three-state renderer needs no new vocabulary, and
// `valueState` is Phase 0's rule verbatim: a value field is legal only in `ok`.

export const RESULT_KIND = Object.freeze({
  GAUGE: "gauge",
  COUNTER: "counter",
  TIMESTAMP: "timestamp",
  STATE: "state",
});

export const RESULT_KIND_KEYS = Object.freeze(Object.values(RESULT_KIND).slice().sort());

export const RESULT_BUCKET_KIND = Object.freeze({
  CURRENT: "current",
  HOUR: "hour",
  DAY: "day",
});

// A `current` result has no meaningful bucket start. Phase 3 chose the UTC epoch
// sentinel over a nullable column for exactly this, because a nullable member of
// a primary key does not behave under upsert. Same choice, same reason.
export const CURRENT_BUCKET_START = new Date(0).toISOString();

// ─── 6. Small validators ────────────────────────────────────────────────────

export const SERVICE_KEY_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
export const RESULT_KEY_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
export const SERVICE_VERSION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/;
// The token a `state` result may carry — the database CHECK on
// `verse_service_results.value_state_token`, verbatim. A declared statement
// token is held to the same pattern so a statement can always be published.
export const STATE_TOKEN_PATTERN = /^[a-z][a-z0-9_]{0,63}$/;
// Phase 3's metric-key format, so a statement can name the metric it is about.
const METRIC_KEY_PATTERN = /^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)+$/;
const COORDINATE_KIND_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
const COORDINATE_KEY_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,79}$/;

// PHASE 5d. What kind of claim a declared statement makes. A `deviation`
// compares a window against the Verse's own baseline; `silence` says activity
// stopped after there regularly was some; `trend` says a series moved one way
// for several windows; `profile` DESCRIBES a stable shape and is not news.
export const STATEMENT_CATEGORY = Object.freeze({
  DEVIATION: "deviation",
  SILENCE: "silence",
  TREND: "trend",
  PROFILE: "profile",
});

export const STATEMENT_CATEGORY_KEYS = Object.freeze(Object.values(STATEMENT_CATEGORY).slice().sort());

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value, max) {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= max
    && !value.includes(" ");
}

/** Owner-facing prose: bounded, non-empty after trimming, spaces allowed, one line. */
function boundedText(value, max) {
  return typeof value === "string"
    && value.trim().length >= 1
    && value.length <= max
    && !value.includes("\n");
}

function uniqueStrings(list) {
  return Array.isArray(list) && new Set(list).size === list.length;
}

function toMillis(value) {
  if (value == null) return null;
  // Numbers are already epoch milliseconds. Routing them through `Date.parse`
  // would silently return NaN and turn a real position into "no position".
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const time = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(time) ? time : null;
}

function toIso(value) {
  const millis = toMillis(value);
  return millis == null ? null : new Date(millis).toISOString();
}

/**
 * A stored position. PHASE 5b — `event_seq` is a bigint, which PostgREST
 * returns as a JS number for anything below 2^53 and would return as a string
 * beyond it. Both are accepted; anything that is not a non-negative integer is
 * "no position", never a coerced zero, because a zero position would silently
 * mean "replay everything".
 */
function toSeq(value) {
  if (value == null) return null;
  const seq = Number(value);
  return Number.isSafeInteger(seq) && seq >= 0 ? seq : null;
}

/** Milliseconds, from an injected clock or a `Date`. Never reads the wall clock itself. */
function nowMillis(now) {
  const millis = toMillis(typeof now === "function" ? now() : now);
  if (millis == null) throw new Error("serviceOutletContract requires an explicit clock");
  return millis;
}

// ─── 7. The service declaration ─────────────────────────────────────────────
// What a bound service declares: enough for the panel to render it without
// knowing what it is, and enough for a mismatch to be caught at bind time
// rather than at runtime.
//
// `label` and `summary` are the whole of "renderable without knowing the
// service" — owner-facing strings carried in data. `results[]` is the same
// trick for a produced value: the stored row carries a key and a number, the
// declaration carries the label and the kind.
//
// Total: it never throws, and returns the reason instead, so a registry can
// report which entry was rejected rather than dying with a stack.

export function normalizeServiceDeclaration(input) {
  if (!isPlainObject(input)) return { ok: false, reason: "not_an_object" };

  const serviceKey = String(input.serviceKey || "").trim();
  if (!SERVICE_KEY_PATTERN.test(serviceKey)) return { ok: false, reason: "invalid_service_key" };

  const version = String(input.version || "").trim();
  if (!SERVICE_VERSION_PATTERN.test(version)) return { ok: false, reason: "invalid_version" };

  if (!boundedString(input.label, 80)) return { ok: false, reason: "invalid_label" };
  if (!boundedString(input.summary, 240)) return { ok: false, reason: "invalid_summary" };

  const attachmentMode = String(input.attachmentMode || "").trim();
  if (attachmentMode !== ATTACHMENT_MODE.OWNER && attachmentMode !== ATTACHMENT_MODE.PLATFORM) {
    return { ok: false, reason: "invalid_attachment_mode" };
  }

  // Optional for third-party/test declarations compiled against schema v1;
  // production declarations set it. A missing placement is omitted by the
  // panel rather than guessed from a service key.
  const panelSection = input.panelSection == null ? null : String(input.panelSection).trim();
  if (panelSection != null && !SERVICE_PANEL_SECTION_KEYS.includes(panelSection)) {
    return { ok: false, reason: "invalid_panel_section" };
  }

  if (Number(input.outletSchemaVersion) !== OUTLET_SCHEMA_VERSION) {
    return { ok: false, reason: OUTLET_REFUSAL.OUTLET_SCHEMA_MISMATCH };
  }

  const requiredClasses = Array.isArray(input.requiredClasses) ? input.requiredClasses.map(String) : [];
  const optionalClasses = Array.isArray(input.optionalClasses) ? input.optionalClasses.map(String) : [];
  if (requiredClasses.length === 0 && optionalClasses.length === 0) {
    return { ok: false, reason: "declares_no_class" };
  }
  if (!uniqueStrings([...requiredClasses, ...optionalClasses])) {
    return { ok: false, reason: "duplicate_class" };
  }
  for (const classKey of [...requiredClasses, ...optionalClasses]) {
    if (!isKnownDataClass(classKey)) return { ok: false, reason: OUTLET_REFUSAL.UNKNOWN_CLASS };
  }

  const rawResults = Array.isArray(input.results) ? input.results : [];
  const results = [];
  for (const entry of rawResults) {
    if (!isPlainObject(entry)) return { ok: false, reason: "invalid_result_declaration" };
    const resultKey = String(entry.resultKey || "").trim();
    if (!RESULT_KEY_PATTERN.test(resultKey)) return { ok: false, reason: "invalid_result_key" };
    if (!boundedString(entry.label, 80)) return { ok: false, reason: "invalid_result_label" };
    const kind = String(entry.kind || "").trim();
    if (!RESULT_KIND_KEYS.includes(kind)) return { ok: false, reason: "invalid_result_kind" };
    results.push(Object.freeze({ resultKey, label: entry.label, kind }));
  }
  if (!uniqueStrings(results.map((r) => r.resultKey))) return { ok: false, reason: "duplicate_result_key" };

  // PHASE 5d — DECLARED STATEMENTS. A sentence cannot live in a result row: a
  // `state` token is `^[a-z][a-z0-9_]{0,63}$` by database CHECK and a reason is
  // a bounded string. So the prose is AUTHORED HERE, in the declaration, and a
  // published `state` result CHOOSES one of these sentences by token at
  // runtime. The panel renders the text exactly as it renders a label — carried
  // as data, never composed, never looked up by service name. Numbers never
  // ride inside the prose: they are sibling three-state results named in
  // `evidence`, so a statement can never render a figure the rows do not hold.
  const rawStatements = Array.isArray(input.statements) ? input.statements : [];
  const statements = [];
  const stateResultKeys = new Set(results.filter((r) => r.kind === RESULT_KIND.STATE).map((r) => r.resultKey));
  const declaredResultKeys = new Set(results.map((r) => r.resultKey));
  const seenStatements = new Set();
  for (const entry of rawStatements) {
    if (!isPlainObject(entry)) return { ok: false, reason: "invalid_statement_declaration" };
    const resultKey = String(entry.resultKey || "").trim();
    // A statement is chosen by the token of a `state` result. Hanging one off a
    // gauge would make a number mean a sentence.
    if (!stateResultKeys.has(resultKey)) return { ok: false, reason: "statement_result_not_declared_state" };
    const token = String(entry.token || "").trim();
    if (!STATE_TOKEN_PATTERN.test(token)) return { ok: false, reason: "invalid_statement_token" };
    const category = String(entry.category || "").trim();
    if (!STATEMENT_CATEGORY_KEYS.includes(category)) return { ok: false, reason: "invalid_statement_category" };
    if (!boundedText(entry.text, 240)) return { ok: false, reason: "invalid_statement_text" };
    const evidence = Array.isArray(entry.evidence) ? entry.evidence.map(String) : [];
    if (!uniqueStrings(evidence) || evidence.some((key) => key === resultKey || !declaredResultKeys.has(key))) {
      return { ok: false, reason: "statement_evidence_not_declared" };
    }
    const about = entry.about == null ? null : normalizeStatementAbout(entry.about);
    if (entry.about != null && !about) return { ok: false, reason: "invalid_statement_about" };
    const pair = `${resultKey} ${token}`;
    if (seenStatements.has(pair)) return { ok: false, reason: "duplicate_statement" };
    seenStatements.add(pair);
    statements.push(Object.freeze({
      resultKey, token, category, text: entry.text, evidence: Object.freeze([...evidence]), about,
    }));
  }

  return {
    ok: true,
    declaration: Object.freeze({
      serviceKey,
      version,
      label: input.label,
      summary: input.summary,
      attachmentMode,
      panelSection,
      outletSchemaVersion: OUTLET_SCHEMA_VERSION,
      requiredClasses: Object.freeze([...requiredClasses].sort()),
      optionalClasses: Object.freeze([...optionalClasses].sort()),
      declaredClasses: Object.freeze([...new Set([...requiredClasses, ...optionalClasses])].sort()),
      results: Object.freeze(results),
      statements: Object.freeze(statements),
    }),
  };
}

/**
 * PHASE 5d — what a statement is ABOUT, so an owner asking "why does it say
 * that" can be pointed at the exact rollup coordinate: a metric key, the
 * aggregate field, the coordinate pair and the grain. Reconstructibility is the
 * exit gate of the phase; this is the half of it that lives in data.
 */
function normalizeStatementAbout(input) {
  if (!isPlainObject(input)) return null;
  const metricKey = String(input.metricKey || "").trim();
  const field = String(input.field || "").trim();
  if (!METRIC_KEY_PATTERN.test(metricKey)) return null;
  if (!/^[a-z][a-z0-9_]{0,63}$/.test(field)) return null;
  const coordinateKind = String(input.coordinateKind ?? "verse").trim();
  const coordinateKey = String(input.coordinateKey ?? "all").trim();
  if (!COORDINATE_KIND_PATTERN.test(coordinateKind) || !COORDINATE_KEY_PATTERN.test(coordinateKey)) return null;
  const grain = input.grain == null ? null : String(input.grain).trim();
  if (grain != null && !["hour", "day", "current"].includes(grain)) return null;
  return Object.freeze({ metricKey, field, coordinateKind, coordinateKey, grain });
}

/** The declared statement a published `state` token selects, or null. */
export function declaredStatementFor(declaration, resultKey, token) {
  const statements = declaration?.statements;
  if (!Array.isArray(statements)) return null;
  const key = String(resultKey || "");
  const value = String(token || "");
  return statements.find((entry) => entry.resultKey === key && entry.token === value) || null;
}

// ─── 8. The tap decision ────────────────────────────────────────────────────
// "May this service read this class." No actor, no membership, no role — this is
// answered against the binding alone, and it refuses PER CLASS rather than
// wholesale, which is the point of a typed hydrant.

export function authorizeTap({ declaration, binding, classKey } = {}) {
  const key = String(classKey || "");
  if (!declaration) return refusal(OUTLET_REFUSAL.UNKNOWN_SERVICE);
  if (!isKnownDataClass(key)) return refusal(OUTLET_REFUSAL.UNKNOWN_CLASS);
  if (!binding) return refusal(OUTLET_REFUSAL.NOT_ATTACHED);
  if (binding.state === BINDING_STATE.PAUSED) return refusal(OUTLET_REFUSAL.BINDING_PAUSED);
  if (binding.state === BINDING_STATE.DETACHED) return refusal(OUTLET_REFUSAL.BINDING_DETACHED);
  if (binding.state !== BINDING_STATE.ACTIVE) return refusal(OUTLET_REFUSAL.NOT_ATTACHED);
  if (Number(binding.outletSchemaVersion) !== OUTLET_SCHEMA_VERSION) {
    return refusal(OUTLET_REFUSAL.OUTLET_SCHEMA_MISMATCH);
  }
  const granted = Array.isArray(binding.grantedClasses) ? binding.grantedClasses.map(String) : [];
  if (!granted.includes(key)) return refusal(OUTLET_REFUSAL.CLASS_NOT_GRANTED);
  return Object.freeze({ allowed: true, reason: null, classKey: key });

  function refusal(reason) {
    return Object.freeze({ allowed: false, reason, classKey: key });
  }
}

// ─── 9. Rate limits ─────────────────────────────────────────────────────────
// A pull model puts the service in control of its own rate, so the hydrant
// bounds it. A binding may TIGHTEN a class default and can never loosen it —
// the same one-way rule Phase 0 applied to confirmation, where a manifest row
// may raise it and can never lower it.

export function resolveTapLimits({ classDescriptor, tap } = {}) {
  const descriptor = classDescriptor || {};
  const requestedBatch = Number(tap?.maxBatch);
  const requestedInterval = Number(tap?.minPullIntervalMs);
  const maxBatch = Number.isFinite(requestedBatch) && requestedBatch > 0
    ? Math.min(requestedBatch, descriptor.defaultMaxBatch)
    : descriptor.defaultMaxBatch;
  const minPullIntervalMs = Number.isFinite(requestedInterval) && requestedInterval >= 0
    ? Math.max(requestedInterval, descriptor.defaultMinPullIntervalMs)
    : descriptor.defaultMinPullIntervalMs;
  return Object.freeze({ maxBatch, minPullIntervalMs });
}

// ─── 10. Planning a pull ────────────────────────────────────────────────────
// Pure: given the tap's stored position, the class descriptor and the clock,
// decide what the next pull may do. The store is only consulted after this
// says `ready`, so a throttled or gapped tap costs no query at all.
//
// THE POSITION IS A SEQUENCE (Phase 5b), THE HORIZON IS STILL A CLOCK.
//
// 5a's cursor was the `(created_at, id)` pair and 5a named a monotonic sequence
// column as the proper fix. Phase 5b's reviewed migration added
// `verse_operational_events.event_seq`, so the position is now ONE INTEGER:
// total, stable, tie-free, and immune to a clock that steps backwards.
//
// THE SAFETY HORIZON STAYS, and the reason is worth stating because the obvious
// reading is that a sequence removes the need for it. It does not. A sequence
// value is allocated at INSERT and becomes visible at COMMIT, so a transaction
// that holds seq 100 open while seq 101 commits still makes 100 appear after a
// reader has passed 101 — the sequence fixed ORDER, not VISIBILITY. Nothing is
// served newer than `now − safetyLagMs`, and the honest guarantee is unchanged
// from 5a's: at-least-once for any event whose transaction commits within
// `safetyLagMs` of its own `created_at`.
//
// What genuinely improved: ties are impossible, the comparison is one integer,
// and a hole in the sequence is VISIBLE — which no timestamp ordering can ever
// offer, and which is what a later phase would need to close the residual
// rather than bound it.

export const DEFAULT_SAFETY_LAG_MS = 5_000;

export function planPull({
  declaration,
  binding,
  tap,
  classKey,
  now,
  safetyLagMs = DEFAULT_SAFETY_LAG_MS,
} = {}) {
  const decision = authorizeTap({ declaration, binding, classKey });
  if (!decision.allowed) {
    return Object.freeze({ state: PULL_STATE.REFUSED, reason: decision.reason, classKey: decision.classKey });
  }

  const descriptor = dataClassDescriptor(classKey);
  const limits = resolveTapLimits({ classDescriptor: descriptor, tap });
  const at = nowMillis(now);
  const horizonMs = at - Math.max(0, Number(safetyLagMs) || 0);

  const lastServedAt = toMillis(tap?.lastServedAt);
  if (lastServedAt != null) {
    const waited = at - lastServedAt;
    if (waited < limits.minPullIntervalMs) {
      return Object.freeze({
        state: PULL_STATE.THROTTLED,
        reason: null,
        classKey: descriptor.key,
        retryAfterMs: limits.minPullIntervalMs - waited,
        limits,
      });
    }
  }

  // A tap that has never pulled starts at the oldest point the class can still
  // serve. That is not a gap — nothing was missed, because nothing was owed.
  const oldestAvailableAtMs = at - descriptor.replayWindowMs;
  const cursorAtMs = toMillis(tap?.cursorAt);

  // A GAP IS REPORTED ONCE PER CROSSING, NOT CONTINUOUSLY. Acknowledging a gap
  // leaves the cursor sitting exactly on the window edge, and the edge keeps
  // moving — so a naive "cursor older than the window" check re-gaps a service
  // the moment it waits even the interval the hydrant itself imposes on it, and
  // the service can never escape. Once an acknowledgement exists it stands until
  // it is ITSELF older than the replay window, which means the service has been
  // away for another full window and genuinely has a new hole.
  const gapAcknowledgedAtMs = toMillis(tap?.gapAcknowledgedAt);
  const behindWindow = cursorAtMs != null && cursorAtMs < oldestAvailableAtMs;
  const gapPending = behindWindow
    && (gapAcknowledgedAtMs == null || gapAcknowledgedAtMs < oldestAvailableAtMs);

  if (gapPending) {
    return Object.freeze({
      state: PULL_STATE.GAP,
      reason: null,
      classKey: descriptor.key,
      cursorAt: toIso(cursorAtMs),
      oldestAvailableAt: new Date(oldestAvailableAtMs).toISOString(),
      missedFrom: toIso(cursorAtMs),
      missedThrough: new Date(oldestAvailableAtMs).toISOString(),
      limits,
    });
  }

  // Never read below the window: a cursor that has drifted behind an
  // acknowledged edge is clamped, and its SEQUENCE is dropped with it, because
  // a sequence identifies a row at the ORIGINAL position and means nothing at
  // the clamped one. The window floor is the only bound left, exactly as it is
  // for a tap that has never pulled.
  const clamped = behindWindow;
  const fromMs = cursorAtMs == null
    ? oldestAvailableAtMs
    : Math.max(cursorAtMs, oldestAvailableAtMs);
  if (horizonMs <= fromMs) {
    return Object.freeze({
      state: PULL_STATE.EMPTY,
      reason: null,
      classKey: descriptor.key,
      from: new Date(fromMs).toISOString(),
      through: new Date(horizonMs).toISOString(),
      limits,
    });
  }

  const cursorSeq = toSeq(tap?.cursorSeq);

  return Object.freeze({
    state: PULL_STATE.READY,
    reason: null,
    classKey: descriptor.key,
    carriesActorIdentity: descriptor.carriesActorIdentity === true,
    from: new Date(fromMs).toISOString(),
    fromSeq: clamped ? null : cursorSeq,
    through: new Date(horizonMs).toISOString(),
    limits,
  });
}

// ─── 11. Planning an acknowledgement ────────────────────────────────────────
// The cursor advances ONLY here, and only to a position inside the batch the
// hydrant actually served. Forward past the batch would be a skip the service
// chose; backward would be a replay the service chose. Both are refused by
// name, which is what makes at-least-once a property rather than a hope.

export function planAcknowledgement({ tap, position } = {}) {
  const servedThroughSeq = toSeq(tap?.servedThroughSeq);
  if (servedThroughSeq == null) {
    return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.NOTHING_SERVED });
  }
  const seq = toSeq(position?.seq);
  if (seq == null) return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.ACK_OUT_OF_RANGE });

  // PHASE 5b — one integer comparison replaces the timestamp pair. A position
  // past the served batch is a skip the service chose; one behind the cursor is
  // a replay it chose. Both are still refused by name.
  if (seq > servedThroughSeq) {
    return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.ACK_OUT_OF_RANGE });
  }
  const cursorSeq = toSeq(tap?.cursorSeq);
  if (cursorSeq != null && seq < cursorSeq) {
    return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.ACK_BACKWARD });
  }

  // A SERVICE ACKNOWLEDGES AN ITEM, NOT A NUMBER. The timestamp is required
  // alongside the sequence and is stored beside it — never compared against it.
  // The replay window is time-based, so a cursor whose sequence advanced while
  // its timestamp stood still would eventually gap a service that is perfectly
  // caught up. That is the same class of defect as 5a §I7's decaying posture,
  // and every served item carries `occurredAt` precisely so it cannot happen.
  const at = toIso(position?.at);
  if (!at) return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.ACK_OUT_OF_RANGE });

  return Object.freeze({ ok: true, reason: null, cursorSeq: seq, cursorAt: at });
}

// ─── 12. Results ────────────────────────────────────────────────────────────
// A published result must name a key the service DECLARED. A service cannot
// invent a result the panel has no label for, because a value with no label is
// exactly the unlabelled numeric approximation Phase 4 removed.

export function normalizeResultInput({ declaration, input } = {}) {
  if (!declaration) return { ok: false, reason: OUTLET_REFUSAL.UNKNOWN_SERVICE };
  if (!isPlainObject(input)) return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };

  const resultKey = String(input.resultKey || "").trim();
  const declared = declaration.results.find((entry) => entry.resultKey === resultKey);
  if (!declared) return { ok: false, reason: OUTLET_REFUSAL.UNDECLARED_RESULT };

  const bucketKind = String(input.bucketKind || RESULT_BUCKET_KIND.CURRENT);
  if (!Object.values(RESULT_BUCKET_KIND).includes(bucketKind)) {
    return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
  }
  const bucketStart = bucketKind === RESULT_BUCKET_KIND.CURRENT
    ? CURRENT_BUCKET_START
    : toIso(input.bucketStart);
  if (!bucketStart) return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };

  const valueState = String(input.valueState || VALUE_STATE.OK);
  if (!Object.values(VALUE_STATE).includes(valueState)) {
    return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
  }

  let valueNumeric = null;
  let valueToken = null;
  let reason = null;

  if (valueState === VALUE_STATE.OK) {
    if (declared.kind === RESULT_KIND.STATE) {
      valueToken = String(input.value ?? "").trim();
      if (!STATE_TOKEN_PATTERN.test(valueToken)) {
        return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
      }
    } else {
      const numeric = Number(input.value);
      if (!Number.isFinite(numeric) || !Number.isSafeInteger(Math.trunc(numeric)) || numeric < 0) {
        return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
      }
      valueNumeric = Math.trunc(numeric);
    }
  } else {
    // A value field is legal ONLY in `ok`. Phase 0 made this a shape rather than
    // a convention and Phase 3 proved the database CHECK rejects the other case
    // with 23514; refusing here means the row never reaches it.
    reason = String(input.reason || "").trim();
    if (!boundedString(reason, 120)) return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
    if (input.value !== undefined) return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
  }

  const computedAt = toIso(input.computedAt);
  if (!computedAt) return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
  const coversFrom = input.coversFrom == null ? null : toIso(input.coversFrom);
  const coversTo = input.coversTo == null ? null : toIso(input.coversTo);
  if ((input.coversFrom != null && !coversFrom) || (input.coversTo != null && !coversTo)) {
    return { ok: false, reason: OUTLET_REFUSAL.INVALID_RESULT };
  }

  return {
    ok: true,
    result: Object.freeze({
      resultKey,
      kind: declared.kind,
      bucketKind,
      bucketStart,
      valueState,
      valueNumeric,
      valueToken,
      reason,
      computedAt,
      coversFrom,
      coversTo,
    }),
  };
}

/** The three-state envelope a stored result projects to. Phase 4 renders this shape already. */
export function resultEnvelope(row) {
  const state = String(row?.value_state ?? row?.valueState ?? VALUE_STATE.OK);
  if (state !== VALUE_STATE.OK) {
    return Object.freeze({ state, reason: String(row?.reason || "not_computed") });
  }
  const token = row?.value_state_token ?? row?.valueToken ?? null;
  if (token != null) return Object.freeze({ state: VALUE_STATE.OK, value: String(token) });
  const numeric = Number(row?.value_numeric ?? row?.valueNumeric);
  return Object.freeze({ state: VALUE_STATE.OK, value: Number.isFinite(numeric) ? numeric : 0 });
}

// ─── 13. Derived health ─────────────────────────────────────────────────────
// D6. What the hydrant STORES is what actually happened at the boundary —
// nothing is trusted to self-report. What it DERIVES is everything that changes
// because time passed, which nothing writes and nothing can leave stale.

export const TAP_POSTURE = Object.freeze({
  NEVER_PULLED: "never_pulled",
  SERVING: "serving",
  CAUGHT_UP: "caught_up",
  SILENT: "silent",
  GAP_PENDING: "gap_pending",
  PAST_REPLAY_WINDOW: "past_replay_window",
});

// "Caught up" CANNOT be derived from how old the cursor is. A Verse with no
// traffic for a week leaves a fully-caught-up service holding a week-old
// cursor, and calling that "lagging" is exactly the unlabelled approximation
// Phase 4 removed. What answers the question honestly is the outcome of the
// last pull, which the hydrant itself recorded: an `empty` pull means there was
// nothing more to serve.
export function deriveTapHealth({ tap, classKey, now } = {}) {
  const descriptor = dataClassDescriptor(classKey);
  if (!descriptor) return null;
  const at = nowMillis(now);
  const cursorAtMs = toMillis(tap?.cursorAt);
  const lastServedAtMs = toMillis(tap?.lastServedAt);
  const gapAcknowledgedAtMs = toMillis(tap?.gapAcknowledgedAt);
  const oldestAvailableAtMs = at - descriptor.replayWindowMs;
  const silenceThresholdMs = descriptor.defaultMinPullIntervalMs * 10;

  const behindWindow = cursorAtMs != null && cursorAtMs < oldestAvailableAtMs;
  const gapPending = behindWindow
    && (gapAcknowledgedAtMs == null || gapAcknowledgedAtMs < oldestAvailableAtMs);

  let posture;
  if (gapPending) posture = TAP_POSTURE.PAST_REPLAY_WINDOW;
  else if (tap?.lastOutcome === TAP_OUTCOME.GAP) posture = TAP_POSTURE.GAP_PENDING;
  else if (lastServedAtMs == null) posture = TAP_POSTURE.NEVER_PULLED;
  else if (at - lastServedAtMs > silenceThresholdMs) posture = TAP_POSTURE.SILENT;
  else if (tap?.lastOutcome === TAP_OUTCOME.SERVED) posture = TAP_POSTURE.SERVING;
  else if (tap?.lastOutcome === TAP_OUTCOME.EMPTY) posture = TAP_POSTURE.CAUGHT_UP;
  else posture = TAP_POSTURE.SILENT;

  return Object.freeze({
    classKey: descriptor.key,
    posture,
    // PHASE 5b — the position itself, so an operator surface can show where a
    // service actually is rather than only how old that is.
    cursorSeq: toSeq(tap?.cursorSeq),
    cursorAt: toIso(cursorAtMs),
    // How old the ACKNOWLEDGED POSITION is — deliberately not called "lag",
    // because it does not measure distance from the head of the stream and
    // nothing here can measure that without reading the producer.
    cursorAgeMs: cursorAtMs == null ? null : Math.max(0, at - cursorAtMs),
    silentForMs: lastServedAtMs == null ? null : Math.max(0, at - lastServedAtMs),
    lastServedAt: toIso(lastServedAtMs),
    lastOutcome: tap?.lastOutcome ?? null,
    replayWindowMs: descriptor.replayWindowMs,
    oldestAvailableAt: new Date(oldestAvailableAtMs).toISOString(),
    gapAcknowledgedAt: toIso(tap?.gapAcknowledgedAt),
    gapMissedFrom: toIso(tap?.gapMissedFrom),
    gapMissedThrough: toIso(tap?.gapMissedThrough),
  });
}

// ─── 14. Lifecycle transitions ──────────────────────────────────────────────
// The transition table, as data. A transition that is not listed is refused by
// name rather than by falling through to a default.

const TRANSITIONS = Object.freeze({
  [BINDING_ACTION.ATTACH]: Object.freeze([null, BINDING_STATE.DETACHED, BINDING_STATE.ACTIVE]),
  [BINDING_ACTION.PAUSE]: Object.freeze([BINDING_STATE.ACTIVE]),
  [BINDING_ACTION.RESUME]: Object.freeze([BINDING_STATE.PAUSED]),
  [BINDING_ACTION.DETACH]: Object.freeze([BINDING_STATE.ACTIVE, BINDING_STATE.PAUSED]),
  [BINDING_ACTION.RESET_TAP]: Object.freeze([BINDING_STATE.ACTIVE, BINDING_STATE.PAUSED]),
});

export function planTransition({ action, binding, declaration, grantedClasses } = {}) {
  const verb = String(action || "");
  const allowedFrom = TRANSITIONS[verb];
  if (!allowedFrom) return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.INVALID_TRANSITION });
  if (!declaration) return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.UNKNOWN_SERVICE });

  const current = binding ? String(binding.state) : null;
  if (!allowedFrom.includes(current)) {
    return Object.freeze({
      ok: false,
      reason: current == null ? OUTLET_REFUSAL.NOT_ATTACHED : OUTLET_REFUSAL.INVALID_TRANSITION,
    });
  }

  if (verb !== BINDING_ACTION.ATTACH) {
    return Object.freeze({
      ok: true,
      reason: null,
      nextState: verb === BINDING_ACTION.PAUSE
        ? BINDING_STATE.PAUSED
        : verb === BINDING_ACTION.DETACH
          ? BINDING_STATE.DETACHED
          : BINDING_STATE.ACTIVE,
      grantedClasses: binding ? [...(binding.grantedClasses || [])] : [],
      preserveCursors: verb !== BINDING_ACTION.DETACH,
    });
  }

  const requested = Array.isArray(grantedClasses) && grantedClasses.length
    ? [...new Set(grantedClasses.map(String))].sort()
    : [...declaration.declaredClasses];
  for (const classKey of requested) {
    if (!isKnownDataClass(classKey)) {
      return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.UNKNOWN_CLASS });
    }
    if (!declaration.declaredClasses.includes(classKey)) {
      // A grant the service never asked for is a mistake, not generosity.
      return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.UNKNOWN_CLASS });
    }
  }
  for (const required of declaration.requiredClasses) {
    if (!requested.includes(required)) {
      return Object.freeze({ ok: false, reason: OUTLET_REFUSAL.REQUIRED_CLASS_NOT_GRANTED });
    }
  }

  // D5 — an upgrade over an active binding preserves cursors when the new
  // declaration keeps the same outlet schema version and still needs no class it
  // has not been granted. Silently resetting a cursor on a version bump would
  // replay an unbounded amount of history with nobody asking for it.
  const isUpgrade = current === BINDING_STATE.ACTIVE;
  const preserveCursors = isUpgrade
    && Number(binding.outletSchemaVersion) === OUTLET_SCHEMA_VERSION
    && declaration.requiredClasses.every((key) => requested.includes(key));

  return Object.freeze({
    ok: true,
    reason: null,
    nextState: BINDING_STATE.ACTIVE,
    grantedClasses: requested,
    preserveCursors,
    isUpgrade,
  });
}

/**
 * D3 — who may perform a write against this binding.
 *
 * An owner-initiated write against a platform-mode service is refused by name,
 * never silently ignored, and the inverse is refused too: a platform-mode
 * binding is not an owner's to pause, detach or re-grant, and an owner-mode
 * service is not attached behind the owner's back.
 */
export function authorizeBindingWrite({ declaration, initiator } = {}) {
  if (!declaration) return Object.freeze({ allowed: false, reason: OUTLET_REFUSAL.UNKNOWN_SERVICE });
  const who = String(initiator || "");
  if (who === "operator") return Object.freeze({ allowed: true, reason: null });
  if (who !== "owner") return Object.freeze({ allowed: false, reason: OUTLET_REFUSAL.INVALID_TRANSITION });
  return declaration.attachmentMode === ATTACHMENT_MODE.OWNER
    ? Object.freeze({ allowed: true, reason: null })
    : Object.freeze({ allowed: false, reason: OUTLET_REFUSAL.PLATFORM_MANAGED });
}
