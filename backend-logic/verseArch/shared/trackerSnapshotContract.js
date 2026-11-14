/**
 * Tracker snapshot contract — Phase 0 of the Aesthetic + Self-Verse data
 * pipeline reconstruction.
 *
 * WHAT IS AND IS NOT CHANGING
 *
 * The Tracker's COMPUTATIONAL ENGINE IS CORRECT and is not being touched.
 * Independent recalculation against production agreed with persisted state:
 * `core` = the user's `taste_emb` classified against canonical `seed_emb`;
 * `lately` = recency-weighted recent feed-event embeddings classified the same
 * way; plus their relationship. That is trustworthy and stays.
 *
 * What is broken is everything AROUND the engine — how snapshots are versioned,
 * persisted, refreshed, and presented:
 *
 *   - `TRACKER_CONFIG.version` is `2` and is the only version marker written
 *     into a snapshot (`aestheticTrackerEngine.js:1117`). It identifies the
 *     SCHEMA, not the algorithm, so a snapshot computed by an older algorithm
 *     is indistinguishable from a current one. Every observed persisted
 *     snapshot was `version: 2`, including ones carrying obsolete widget
 *     semantics.
 *   - Every surface re-derives its own presentation. The compact card, phone
 *     hero, tablet mini and profile tag each reinterpret core-vs-lately
 *     priority, forming-vs-ready, headline and "trust" differently from the
 *     full overlay. Tags can display labels while status is `forming`.
 *   - Persistence rewrites the WHOLE `acc_settings` JSON, so two overlapping
 *     writes can lose unrelated settings.
 *   - `taste.tracking` / `taste.resetAt` are honored by the keyword path but
 *     ignored by the embedding-based lately path, so a paused tracker keeps
 *     advancing.
 *   - Refresh is not coalesced: production showed clustered duplicate
 *     recomputations, and the 20-minute recompute window disagrees with the
 *     45-minute soft-stale contract.
 *   - At recon time all 21 persisted snapshots were stale and 9 of 30 active
 *     Aesthetic subaccounts had none at all.
 *
 * THE FIX THIS FILE DECLARES
 *
 * One versioned canonical snapshot with an ENGINE REVISION separate from the
 * schema version, one backend-authored presentation block that every surface
 * renders without reinterpretation, and one named user-facing metric.
 *
 * This module is data + pure helpers only. Wiring happens in Phase 5.
 */

/**
 * Schema version — the SHAPE of the snapshot. Bump when fields are added,
 * removed or retyped. This is what `TRACKER_CONFIG.version` already meant.
 */
export const TRACKER_SCHEMA_VERSION = 3;

/**
 * Engine revision — the BEHAVIOR that produced the snapshot. Bump whenever the
 * classification, weighting, status thresholds, or widget semantics change,
 * even if the shape does not.
 *
 * This is the field whose absence caused the observed defect: a snapshot with
 * obsolete widget semantics was indistinguishable from a current one because
 * both said `version: 2`. A snapshot whose `engineRevision` is not the current
 * value is STALE BY DEFINITION and must be recomputed regardless of its age.
 *
 * Rule: never reuse a revision value, and never bump the schema version as a
 * substitute for bumping this one.
 */
// 2026-11-13.sharpened.r2 (release 2.2.17, owner item 12): the embedding taste vector is sharpened before it is
// normalised (trackerEmbeddingTaste.js), and the core layer carries `readiness`; every r1 snapshot is rebuilt.
// 2026-11-13.core-hysteresis.r3 (release 2.2.18, owner item 2): the core has hysteresis (layers.core.pendingCore and
// layers.core.committedCore) and a ready core stays ready down to v2.core.stayReadyConfidence; every r2 snapshot is
// rebuilt, against its own committed core.
// 2026-11-14.long-term-core.r4 (release 2.2.18a, owner 14 Nov): the core reads its own long-term state
// (trackerCoreLongTerm.js: a 21-day-half-life sum of every interaction) and forms after 8 active hours over 3 days;
// the lately layer is the last 4 days (12-hour half-life). Every r3 snapshot is rebuilt; the first r4 compute is a
// change of definition (no hold, no inbox item).
export const TRACKER_ENGINE_REVISION = "2026-11-14.lately-post-vote.r5";

/** Backend-authored status. Clients render it; they never re-derive it. */
export const TRACKER_STATUS = Object.freeze({
  FORMING: "forming",
  READY: "ready",
  PAUSED: "paused",
});

/**
 * Which layer the presentation leads with. Authored ONCE by the backend.
 *
 * Today each surface picks its own emphasis — the tablet mini leads with
 * `lately` while the full overlay leads balanced/core-first, which is a
 * user-visible contradiction between two views of the same data.
 */
export const TRACKER_PRIORITY = Object.freeze({
  CORE: "core",
  LATELY: "lately",
  BALANCED: "balanced",
});

/**
 * The single user-facing metric.
 *
 * Raw model confidence and the displayed support-adjusted percentage are
 * materially different numbers, and clients were each computing their own. One
 * name, one definition, authored by the backend:
 *
 *   - `confidence`  — raw model confidence in the identity classification.
 *   - `support`     — how much evidence backs it (interaction volume/coverage).
 *   - `displayed`   — THE number a surface may render, and the only one.
 *
 * A client that wants a percentage renders `displayed`. It may not compute one.
 */
export const TRACKER_METRIC_KEYS = Object.freeze({
  CONFIDENCE: "confidence",
  SUPPORT: "support",
  DISPLAYED: "displayed",
});

/**
 * Canonical snapshot shape. Fields marked NEW do not exist today.
 *
 * `sourceEventWatermark` is what makes coalesced refresh safe: an interaction
 * advances the watermark and marks the snapshot dirty, and a refresh that has
 * already covered that watermark can be skipped rather than duplicated.
 */
export const TRACKER_SNAPSHOT_FIELDS = Object.freeze([
  "schemaVersion",          // NEW — was conflated with engine behavior
  "engineRevision",         // NEW — the invalidation key
  "computedAt",
  "sourceEventWatermark",   // NEW — newest event id/timestamp folded in
  "revision",               // NEW — monotonic, used for compare-and-swap
  "layers",                 // { core, lately }
  "relationship",
  "status",                 // backend-authored
  "priority",               // backend-authored
  "metrics",                // { confidence, support, displayed }
  "widget",                 // backend-authored headline/presentation
  "freshness",              // { computedAt, staleAfter, isStale }
  "provenance",             // { engineRevision, eventCount, coverage }
]);

/**
 * Freshness policy.
 *
 * The existing config has a 20-minute recompute window and a 45-minute
 * soft-stale window, which meant a snapshot could be presented as fresh by one
 * rule while another considered it stale. One boundary now, plus an explicit
 * hard limit past which a snapshot must not be served at all without a
 * refresh attempt.
 */
export const TRACKER_FRESHNESS = Object.freeze({
  freshMs: 1000 * 60 * 20,       // serve as-is
  staleAfterMs: 1000 * 60 * 45,  // serve, labelled stale, refresh in background
  hardExpiryMs: 1000 * 60 * 60 * 24, // beyond this, recompute before serving
});

/** Refresh coalescing. Interactions mark dirty; they do not each recompute. */
export const TRACKER_REFRESH = Object.freeze({
  /** One in-flight refresh per subaccount. */
  singleFlight: true,
  /** Collapse a burst of interactions into one recompute. */
  debounceMs: 1000 * 15,
  /** Floor between successive recomputes for one subaccount, regardless of events. */
  minIntervalMs: 1000 * 60 * 5,
  /** Bound on the re-materialization sweep so a rollout cannot become a storm. */
  rebuildBatchSize: 25,
  rebuildIntervalMs: 1000 * 60,
});

/**
 * Persistence.
 *
 * Decision recorded here rather than left open: a DEDICATED TABLE keyed by
 * subaccount, with a `revision` column for compare-and-swap.
 *
 * Rationale — writing the snapshot into `acc_settings` requires read-modify-write
 * of a shared JSON blob, so two overlapping writers can drop each other's
 * unrelated settings. That risk cannot be removed while the snapshot shares a
 * document with unrelated configuration. A dedicated row also makes staleness
 * QUERYABLE, which the re-materialization sweep needs in order to find the
 * 21 stale and 9 missing snapshots without scanning every subaccount's JSON.
 *
 * `acc_settings.aesthetic_tracker` remains readable as a bootstrap source
 * during migration; it stops being the write target.
 */
export const TRACKER_PERSISTENCE = Object.freeze({
  mode: "dedicated_table",
  table: "verse_tracker_snapshots",
  keyColumns: ["subaccount_id", "verse_type"],
  casColumn: "revision",
  legacyBootstrapPath: "acc_settings.aesthetic_tracker",
});

/**
 * Is a persisted snapshot still valid?
 *
 * Engine revision is checked BEFORE age: a snapshot produced by a superseded
 * algorithm is invalid no matter how recently it was written. This is the check
 * that `version: 2` could not express.
 */
export function isSnapshotCurrent(snapshot, now = Date.now()) {
  if (!snapshot || typeof snapshot !== "object") {
    return { current: false, reason: "missing" };
  }
  if (snapshot.engineRevision !== TRACKER_ENGINE_REVISION) {
    return { current: false, reason: "engine_revision_superseded" };
  }
  if (Number(snapshot.schemaVersion) !== TRACKER_SCHEMA_VERSION) {
    return { current: false, reason: "schema_version_mismatch" };
  }
  const computedAt = Date.parse(snapshot.computedAt || "");
  if (!Number.isFinite(computedAt)) {
    return { current: false, reason: "no_computed_at" };
  }
  const age = now - computedAt;
  if (age > TRACKER_FRESHNESS.hardExpiryMs) {
    return { current: false, reason: "hard_expired" };
  }
  if (age > TRACKER_FRESHNESS.staleAfterMs) {
    return { current: true, stale: true, reason: "soft_stale", ageMs: age };
  }
  return { current: true, stale: false, ageMs: age };
}

/**
 * Should a surface display identity labels?
 *
 * Single authority for the rule that tags were violating: while `forming` or
 * `paused`, a surface renders the status, not an identity label.
 */
export function mayDisplayIdentity(snapshot) {
  return snapshot?.status === TRACKER_STATUS.READY;
}

/**
 * Has tracking been paused or reset since this snapshot was computed?
 *
 * `taste.tracking === false` pauses; `taste.resetAt` newer than `computedAt`
 * invalidates. Applied BEFORE both the embedding-based lately path and the
 * keyword fallback — the embedding path ignoring these is why a paused tracker
 * kept advancing.
 */
export function evaluateTrackingControls(tasteSettings, snapshot, now = Date.now()) {
  const tracking = tasteSettings?.tracking;
  const paused = tracking === false;

  const resetAt = Date.parse(tasteSettings?.resetAt || "");
  const computedAt = Date.parse(snapshot?.computedAt || "");
  const resetInvalidates =
    Number.isFinite(resetAt) && (!Number.isFinite(computedAt) || resetAt > computedAt);

  return {
    paused,
    resetInvalidates,
    // A paused tracker must not advance through ANY path, embedding included.
    mayAdvance: !paused,
    // A reset forces recompute from the reset boundary rather than reuse.
    mustRecompute: resetInvalidates,
    effectiveStatus: paused ? TRACKER_STATUS.PAUSED : null,
    windowStart: Number.isFinite(resetAt) ? new Date(resetAt).toISOString() : null,
    evaluatedAt: new Date(now).toISOString(),
  };
}
