// COMMAND PANEL V2 — Phase 5d. The interpretation layer's declaration.
//
// The second real service, and the first consumer of the `rollups` class. It
// reads a Verse's own closed history through the hydrant and says a SMALL
// number of things a number cannot — "this week is unusually quiet for this
// Verse", "activity stopped three weeks ago and has not come back" — compared
// only against that Verse's own past. When nothing is unusual it says nothing,
// and says WHY it is saying nothing.
//
// ─── WHY `analytics_insights` ───────────────────────────────────────────────
//
// 5a §I3: read `roraSupportCatalog` before inventing a second description. The
// catalog already names this service — `RORA_SERVICE_KINDS.ANALYTICS_INSIGHTS`
// — so the platform has one name for one thing, and the service-key isolation
// grep has guarded the token since 5a.
//
// ─── WHY `attachmentMode: owner` ────────────────────────────────────────────
//
// The catalog declares the entry `mode: opt_in` ("owner toggles directly via a
// control"). That is the owner/platform distinction 5a took from the catalog,
// and 5b applied the same reading to moderation. `opt_in` ⇒ `owner`. The
// catalog also still says `implementationStatus: future` and `locked`; that is
// a display projection for the Support surface, which program Decision 2 keeps
// out of V2, and it is recorded in the phase report rather than edited here.
//
// ─── WHAT IT ASKS FOR ───────────────────────────────────────────────────────
//
// `rollups`, required, and NOTHING ELSE. Not `activity` — it carries actor
// identity and §0.3 says deep analytics does not touch members. Not
// `operations` or `content` — an interpretation of history has no business
// holding a raw event trace or a content lifecycle. A rollup is an aggregate;
// `unique_actors` on it is a COUNT, and this service never reads even that.
//
// ─── HOW A SENTENCE SURVIVES THE RESULT BOUNDARY ────────────────────────────
//
// A result row can hold a number or a token, never prose. So every sentence
// this service can ever say is AUTHORED BELOW, in `statements`, and a published
// `state` result chooses one by token. The numbers a sentence rests on are
// sibling three-state results named in `evidence`, each with the window it
// covers, so "why does it say that" is answerable from stored rows — the
// service's own, and the rollup rows `about` points at.
//
// A statement that does not currently stand is published `not_applicable` with
// a reason token. Phase 4's primitives omit `not_applicable`, so silence renders
// as silence — and the `interpretation.*` rows say why it is silent.

import {
  ATTACHMENT_MODE,
  DATA_CLASS,
  OUTLET_SCHEMA_VERSION,
  RESULT_KIND,
  SERVICE_PANEL_SECTION,
  STATEMENT_CATEGORY,
} from "../serviceOutlet/serviceOutletContract.js";

export const INTERPRETATION_SERVICE_KEY = "analytics_insights";
export const INTERPRETATION_SERVICE_VERSION = "1.0.0";

// ─── Result keys ────────────────────────────────────────────────────────────

/** What the service says about ITS OWN run: status, counts, and the history it holds. */
export const INTERPRETATION_RESULT = Object.freeze({
  STATUS: "interpretation.status",
  STATEMENTS: "interpretation.statements",
  HISTORY_SINCE: "interpretation.history_since",
  HISTORY_DAYS: "interpretation.history_days",
  COMPUTED_THROUGH: "interpretation.computed_through",
  LAST_RUN_AT: "interpretation.last_run_at",
});

/**
 * The persisted series — the owner's "refine persistence", literally. Hour and
 * day rows the service derives from served rollups and reads back as its
 * window. Retained by the outlet's own rules (400 days at hour grain).
 */
export const SERIES_RESULT = Object.freeze({
  ACTIVITY_EVENTS: "series.activity.events",
  WRITES_SUCCEEDED: "series.writes.succeeded",
  COVERAGE: "series.coverage",
  GENERATION: "series.generation",
});

/** The statement kinds — one `state` result each. */
export const STATEMENT_RESULT = Object.freeze({
  ACTIVITY_LEVEL: "statement.activity_level",
  ACTIVITY_SILENCE: "statement.activity_silence",
  WRITES_TREND: "statement.writes_trend",
  ACTIVITY_HOURS: "statement.activity_hours",
});

/** The evidence rows beside each statement kind. */
export const STATEMENT_EVIDENCE = Object.freeze({
  [STATEMENT_RESULT.ACTIVITY_LEVEL]: Object.freeze({
    CURRENT: "statement.activity_level.current",
    BASELINE: "statement.activity_level.baseline",
    BASELINE_LOW: "statement.activity_level.baseline_low",
    BASELINE_HIGH: "statement.activity_level.baseline_high",
    BASELINE_WEEKS: "statement.activity_level.baseline_weeks",
    CONFIDENCE: "statement.activity_level.confidence",
  }),
  [STATEMENT_RESULT.ACTIVITY_SILENCE]: Object.freeze({
    SINCE: "statement.activity_silence.since",
    WEEKS: "statement.activity_silence.weeks",
    BASELINE: "statement.activity_silence.baseline",
    CONFIDENCE: "statement.activity_silence.confidence",
  }),
  [STATEMENT_RESULT.WRITES_TREND]: Object.freeze({
    FIRST: "statement.writes_trend.first",
    LAST: "statement.writes_trend.last",
    WEEKS: "statement.writes_trend.weeks",
    CONFIDENCE: "statement.writes_trend.confidence",
  }),
  [STATEMENT_RESULT.ACTIVITY_HOURS]: Object.freeze({
    WINDOW_START: "statement.activity_hours.window_start",
    WINDOW_HOURS: "statement.activity_hours.window_hours",
    SHARE_PERCENT: "statement.activity_hours.share_percent",
    EVENTS: "statement.activity_hours.events",
  }),
});

// ─── Tokens ─────────────────────────────────────────────────────────────────

/** `interpretation.status` — why the Verse has the statements it has, or none. */
export const STATUS_TOKEN = Object.freeze({
  STATEMENTS: "statements",
  NOTHING_UNUSUAL: "nothing_unusual",
  NOTHING_TO_COMPARE: "nothing_to_compare",
  INSUFFICIENT_HISTORY: "insufficient_history",
  HISTORY_GAP: "history_gap",
  GENERATION_CHANGED: "generation_changed",
  CATCHING_UP: "catching_up",
});

/** The closed vocabulary of things this service can say. */
export const STATEMENT_TOKEN = Object.freeze({
  QUIETER: "quieter",
  MUCH_QUIETER: "much_quieter",
  BUSIER: "busier",
  MUCH_BUSIER: "much_busier",
  WENT_SILENT: "went_silent",
  SLOWING: "slowing",
  ACCELERATING: "accelerating",
  CONCENTRATED: "concentrated",
});

export const CONFIDENCE_TOKEN = Object.freeze({
  HIGH: "high",
  MODERATE: "moderate",
});

/** Why a statement kind does NOT currently stand — the `reason` on its `not_applicable` row. */
export const NOT_STANDING_REASON = Object.freeze({
  NOTHING_UNUSUAL: "nothing_unusual",
  NOTHING_TO_COMPARE: "nothing_to_compare",
  INSUFFICIENT_HISTORY: "insufficient_history",
  HISTORY_GAP: "history_gap",
  SOURCE_UNAVAILABLE: "source_unavailable",
  GENERATION_CHANGED: "generation_changed",
  CATCHING_UP: "catching_up",
  SUPERSEDED: "superseded",
});

/** The one token a day's generation row carries when two recipe generations were observed in it. */
export const MIXED_GENERATION_TOKEN = "mixed";
export const GENERATION_TOKEN_PREFIX = "g_";

// ─── The declaration ────────────────────────────────────────────────────────

const ABOUT_ACTIVITY = Object.freeze({
  metricKey: "activity.requests", field: "events", coordinateKind: "verse", coordinateKey: "all", grain: "hour",
});
// The writes series is the sum of every declared WRITE-kind health signal's
// successful writes (`health.message-writes.succeeded`, `health.publication-writes.succeeded`, …),
// recognised by shape from the platform vocabulary, never by recipe. The
// statement points at the service's own series row, which in turn names the
// hour it was folded from.
const ABOUT_WRITES = Object.freeze({
  metricKey: SERIES_RESULT.WRITES_SUCCEEDED, field: "value", coordinateKind: "verse", coordinateKey: "all", grain: "hour",
});

const E = STATEMENT_EVIDENCE;

export const INTERPRETATION_SERVICE_DECLARATION = Object.freeze({
  serviceKey: INTERPRETATION_SERVICE_KEY,
  version: INTERPRETATION_SERVICE_VERSION,
  label: "Analytics insights",
  summary: "Reads this Verse's own closed history and says when something is unusual, compared only against the Verse's own past. Silent when nothing is.",
  attachmentMode: ATTACHMENT_MODE.OWNER,
  panelSection: SERVICE_PANEL_SECTION.ANALYTICS,
  requiredClasses: [DATA_CLASS.ROLLUPS],
  optionalClasses: [],
  outletSchemaVersion: OUTLET_SCHEMA_VERSION,
  results: [
    { resultKey: INTERPRETATION_RESULT.STATUS, label: "Interpretation", kind: RESULT_KIND.STATE },
    { resultKey: INTERPRETATION_RESULT.STATEMENTS, label: "Standing statements", kind: RESULT_KIND.GAUGE },
    { resultKey: INTERPRETATION_RESULT.HISTORY_SINCE, label: "Observed history since", kind: RESULT_KIND.TIMESTAMP },
    { resultKey: INTERPRETATION_RESULT.HISTORY_DAYS, label: "Days observed in the last 91", kind: RESULT_KIND.GAUGE },
    { resultKey: INTERPRETATION_RESULT.COMPUTED_THROUGH, label: "Computed through", kind: RESULT_KIND.TIMESTAMP },
    { resultKey: INTERPRETATION_RESULT.LAST_RUN_AT, label: "Last interpreted", kind: RESULT_KIND.TIMESTAMP },

    { resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, label: "Weekly activity against this Verse's own recent weeks", kind: RESULT_KIND.STATE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].CURRENT, label: "Observed requests, last 7 observed days", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE, label: "Median of the 4 weeks before", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_LOW, label: "Quietest of those 4 weeks", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_HIGH, label: "Busiest of those 4 weeks", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].BASELINE_WEEKS, label: "Weeks in the baseline", kind: RESULT_KIND.GAUGE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_LEVEL].CONFIDENCE, label: "Confidence", kind: RESULT_KIND.STATE },

    { resultKey: STATEMENT_RESULT.ACTIVITY_SILENCE, label: "Activity has stopped", kind: RESULT_KIND.STATE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_SILENCE].SINCE, label: "Last observed activity", kind: RESULT_KIND.TIMESTAMP },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_SILENCE].WEEKS, label: "Weeks without observed activity", kind: RESULT_KIND.GAUGE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_SILENCE].BASELINE, label: "Median weekly requests before the silence", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_SILENCE].CONFIDENCE, label: "Confidence", kind: RESULT_KIND.STATE },

    { resultKey: STATEMENT_RESULT.WRITES_TREND, label: "Successful content writes over the last four weeks", kind: RESULT_KIND.STATE },
    { resultKey: E[STATEMENT_RESULT.WRITES_TREND].FIRST, label: "Successful writes, first of the four weeks", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.WRITES_TREND].LAST, label: "Successful writes, most recent week", kind: RESULT_KIND.COUNTER },
    { resultKey: E[STATEMENT_RESULT.WRITES_TREND].WEEKS, label: "Weeks in the trend", kind: RESULT_KIND.GAUGE },
    { resultKey: E[STATEMENT_RESULT.WRITES_TREND].CONFIDENCE, label: "Confidence", kind: RESULT_KIND.STATE },

    { resultKey: STATEMENT_RESULT.ACTIVITY_HOURS, label: "When activity happens", kind: RESULT_KIND.STATE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_HOURS].WINDOW_START, label: "Busiest four-hour window begins", kind: RESULT_KIND.TIMESTAMP },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_HOURS].WINDOW_HOURS, label: "Window length (hours)", kind: RESULT_KIND.GAUGE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_HOURS].SHARE_PERCENT, label: "Share of requests inside the window (%)", kind: RESULT_KIND.GAUGE },
    { resultKey: E[STATEMENT_RESULT.ACTIVITY_HOURS].EVENTS, label: "Requests counted", kind: RESULT_KIND.COUNTER },

    { resultKey: SERIES_RESULT.ACTIVITY_EVENTS, label: "Observed requests per UTC hour", kind: RESULT_KIND.COUNTER },
    { resultKey: SERIES_RESULT.WRITES_SUCCEEDED, label: "Successful content writes per UTC hour", kind: RESULT_KIND.COUNTER },
    { resultKey: SERIES_RESULT.COVERAGE, label: "Days the service observed", kind: RESULT_KIND.COUNTER },
    { resultKey: SERIES_RESULT.GENERATION, label: "Recipe generation observed", kind: RESULT_KIND.STATE },
  ],
  statements: [
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL,
      token: STATEMENT_TOKEN.QUIETER,
      category: STATEMENT_CATEGORY.DEVIATION,
      text: "Over the last seven observed days, activity in this Verse was well below its own median for the four weeks before it — below every one of those weeks.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_LEVEL]),
      about: ABOUT_ACTIVITY,
    },
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL,
      token: STATEMENT_TOKEN.MUCH_QUIETER,
      category: STATEMENT_CATEGORY.DEVIATION,
      text: "Over the last seven observed days, activity in this Verse fell to a quarter or less of its own median for the four weeks before it.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_LEVEL]),
      about: ABOUT_ACTIVITY,
    },
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL,
      token: STATEMENT_TOKEN.BUSIER,
      category: STATEMENT_CATEGORY.DEVIATION,
      text: "Over the last seven observed days, activity in this Verse was at least double its own median for the four weeks before it — above every one of those weeks.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_LEVEL]),
      about: ABOUT_ACTIVITY,
    },
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL,
      token: STATEMENT_TOKEN.MUCH_BUSIER,
      category: STATEMENT_CATEGORY.DEVIATION,
      text: "Over the last seven observed days, activity in this Verse was at least four times its own median for the four weeks before it.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_LEVEL]),
      about: ABOUT_ACTIVITY,
    },
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_SILENCE,
      token: STATEMENT_TOKEN.WENT_SILENT,
      category: STATEMENT_CATEGORY.SILENCE,
      text: "No activity has been observed in this Verse for at least a week, after weeks in which there regularly was some. It has gone quiet and has not come back.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_SILENCE]),
      about: ABOUT_ACTIVITY,
    },
    {
      resultKey: STATEMENT_RESULT.WRITES_TREND,
      token: STATEMENT_TOKEN.SLOWING,
      category: STATEMENT_CATEGORY.TREND,
      text: "Successful content writes have fallen in each of the last four observed weeks, ending at half or less of where they started.",
      evidence: Object.values(E[STATEMENT_RESULT.WRITES_TREND]),
      about: ABOUT_WRITES,
    },
    {
      resultKey: STATEMENT_RESULT.WRITES_TREND,
      token: STATEMENT_TOKEN.ACCELERATING,
      category: STATEMENT_CATEGORY.TREND,
      text: "Successful content writes have risen in each of the last four observed weeks, ending at double or more where they started.",
      evidence: Object.values(E[STATEMENT_RESULT.WRITES_TREND]),
      about: ABOUT_WRITES,
    },
    {
      resultKey: STATEMENT_RESULT.ACTIVITY_HOURS,
      token: STATEMENT_TOKEN.CONCENTRATED,
      category: STATEMENT_CATEGORY.PROFILE,
      text: "Most observed activity in this Verse falls inside one four-hour window of the day. The window's start is shown in your local time.",
      evidence: Object.values(E[STATEMENT_RESULT.ACTIVITY_HOURS]),
      about: ABOUT_ACTIVITY,
    },
  ],
});

export const STATEMENT_RESULT_KEYS = Object.freeze(Object.values(STATEMENT_RESULT));
