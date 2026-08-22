// COMMAND PANEL V2 — Phase 7.2 §3.4. THE FRESHNESS CONTRACT.
//
// Pure. Takes the latest observation per declared target plus a recipe's
// declared health signals, and answers one question per signal: HOW OLD IS THE
// NEWEST THING WE KNOW, and is that old enough to stop calling it current?
//
// ─── THE DEFECT THIS EXISTS TO BOUND ────────────────────────────────────────
//
// 7.1 §E1, quoted by the brief as the real prize:
//
//   "A dependency that recovered can stay in this state indefinitely: the last
//    observation is only replaced when a later request actually touches that
//    dependency. On a quiet Verse, an outage that ended weeks ago still reads
//    as the latest observation."
//
// A probe on a known cadence makes that observation BOUNDED. If a substrate is
// touched every N minutes, the newest observation is at most N minutes old —
// and only then may a claim about it be phrased as current rather than as last
// observed. Phase 7 forbade the word "active" until this existed. It exists for
// a signal whose targets are FRESH, and for no other signal, which is why the
// wording follows this fact rather than leading it.
//
// ─── AND THE DISTINCTION §8 ASKS FOR ────────────────────────────────────────
//
// "A probe failure is distinguishable from a probe that never ran." Those are
// two different rows — an `unavailable` observation, and no observation at all
// — and they are two different tokens here. 7.1 §H1 is why every conversion in
// this file guards nullish EXPLICITLY: `new Date(null)` is the epoch, not an
// invalid date, so an unguarded age computation turns "never ran" into a
// fifty-six-year-old observation, which is finite, plausible, and wrong.

import { okValue, unavailableValue } from "../../roraArch/contracts/valueState.js";
import {
  PROBE_CLAIM,
  PROBE_CLAIM_TEXT,
  PROBE_FRESHNESS,
  PROBE_FRESHNESS_REASON,
  PROBE_FRESHNESS_REASON_TEXT,
  PROBE_FRESHNESS_TEXT,
  PROBE_OUTCOME,
  probeTargetsForSignal,
} from "./platformProbeContract.js";

/** Instant → epoch ms, or null. The 7.1 §H1 guard, restated where it is needed. */
function asMs(value) {
  if (value == null || value === "") return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** Worst-first, so a mixed set of outcomes reports the worst rather than the newest. */
const OUTCOME_SEVERITY = Object.freeze({
  [PROBE_OUTCOME.AVAILABLE]: 0,
  [PROBE_OUTCOME.DEGRADED]: 1,
  [PROBE_OUTCOME.UNAVAILABLE]: 2,
});

function targetRecord({ target, observation, nowMs, readOk }) {
  const maxAge = Number(target.maxObservationAgeSeconds);
  const base = {
    probeKey: target.key,
    label: target.label,
    substrate: target.substrate,
    maxObservationAgeSeconds: maxAge,
  };
  if (!readOk) {
    return Object.freeze({
      ...base,
      outcome: null,
      reason: PROBE_FRESHNESS_REASON.READ_FAILED,
      observedAt: null,
      age: unavailableValue(PROBE_FRESHNESS_REASON.READ_FAILED),
      latency: unavailableValue(PROBE_FRESHNESS_REASON.READ_FAILED),
      freshness: PROBE_FRESHNESS.READ_FAILED,
    });
  }
  const observedMs = asMs(observation?.observed_at ?? observation?.tick_at);
  if (!observation || observedMs == null) {
    // NOT a stale observation, and not a failed check. There is no row.
    return Object.freeze({
      ...base,
      outcome: null,
      reason: PROBE_FRESHNESS_REASON.NEVER_RAN,
      observedAt: null,
      age: unavailableValue(PROBE_FRESHNESS_REASON.NEVER_RAN),
      latency: unavailableValue(PROBE_FRESHNESS_REASON.NEVER_RAN),
      freshness: PROBE_FRESHNESS.NEVER_RAN,
    });
  }
  const ageSeconds = Math.max(0, Math.round((nowMs - observedMs) / 1000));
  const fresh = ageSeconds <= maxAge;
  const latencyMs = Number(observation.latency_ms);
  return Object.freeze({
    ...base,
    outcome: observation.outcome,
    reason: observation.reason || null,
    observedAt: new Date(observedMs).toISOString(),
    age: okValue(ageSeconds),
    latency: Number.isFinite(latencyMs) && latencyMs >= 0
      ? okValue(latencyMs)
      : unavailableValue("not_measured"),
    freshness: fresh ? PROBE_FRESHNESS.FRESH : PROBE_FRESHNESS.STALE,
  });
}

/**
 * One signal's probe record.
 *
 * A signal is only as fresh as its OLDEST bound target. A dependency that rests
 * on the database and two buckets is not current because the database answered
 * a minute ago; it is current only when everything it rests on did.
 */
function signalRecord({ signal, observations, nowMs, readOk }) {
  const metricKey = `health.${signal.key}`;
  const targets = probeTargetsForSignal(signal.recipeKey, signal.key);
  const base = {
    signalKey: signal.key,
    signalKind: signal.kind,
    metricKey,
    label: signal.label,
  };

  // ── The write signals, and only them ─────────────────────────────────────
  // §3.1's asymmetry, stated on the surface rather than left to be inferred.
  // An owner looking at a green read probe must be able to see that write
  // health is a different and un-probed thing.
  if (targets.length === 0) {
    // A write signal is unprobed BY DECISION; anything else that reaches here is
    // unprobed because the binding does not name it, which is a gap. Two
    // reasons, one token, because both are "nothing checked this" and only one
    // of them is defensible.
    const reason = signal.kind === "write"
      ? PROBE_FRESHNESS_REASON.NOT_PROBED
      : PROBE_FRESHNESS_REASON.UNDECLARED;
    return Object.freeze({
      ...base,
      probed: false,
      claim: null,
      claimText: null,
      freshness: PROBE_FRESHNESS.NOT_PROBED,
      freshnessText: PROBE_FRESHNESS_REASON_TEXT[reason],
      reason,
      observationAge: unavailableValue(reason),
      maxObservationAgeSeconds: null,
      substrateState: null,
      earliestObservedAt: null,
      latestObservedAt: null,
      targets: Object.freeze([]),
    });
  }

  const records = targets.map((target) => targetRecord({
    target,
    observation: observations instanceof Map ? observations.get(target.key) : observations?.[target.key],
    nowMs,
    readOk,
  }));

  const freshness = records.some((record) => record.freshness === PROBE_FRESHNESS.READ_FAILED)
    ? PROBE_FRESHNESS.READ_FAILED
    : records.some((record) => record.freshness === PROBE_FRESHNESS.NEVER_RAN)
      ? PROBE_FRESHNESS.NEVER_RAN
      : records.some((record) => record.freshness === PROBE_FRESHNESS.STALE)
        ? PROBE_FRESHNESS.STALE
        : PROBE_FRESHNESS.FRESH;

  const reason = freshness === PROBE_FRESHNESS.FRESH
    ? null
    : PROBE_FRESHNESS_REASON[freshness === PROBE_FRESHNESS.READ_FAILED
      ? "READ_FAILED"
      : freshness === PROBE_FRESHNESS.NEVER_RAN ? "NEVER_RAN" : "STALE"];

  const ages = records.map((record) => (record.age.state === "ok" ? record.age.value : null));
  const observationAge = ages.every((age) => age != null)
    ? okValue(Math.max(...ages))
    : unavailableValue(reason || PROBE_FRESHNESS_REASON.NEVER_RAN);

  const observedTimes = records.map((record) => asMs(record.observedAt)).filter((ms) => ms != null);

  // The substrate verdict is only produced when it is CURRENT. A stale set of
  // observations still describes something, but calling it the substrate's
  // state is exactly the overclaim this file exists to bound — so the verdict
  // is withheld and the freshness token says why.
  const substrateState = freshness === PROBE_FRESHNESS.FRESH
    ? records.reduce((worst, record) => (
      OUTCOME_SEVERITY[record.outcome] > OUTCOME_SEVERITY[worst] ? record.outcome : worst
    ), PROBE_OUTCOME.AVAILABLE)
    : null;

  return Object.freeze({
    ...base,
    probed: true,
    claim: PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE,
    claimText: PROBE_CLAIM_TEXT[PROBE_CLAIM.SHARED_SUBSTRATE_REACHABLE],
    freshness,
    freshnessText: PROBE_FRESHNESS_TEXT[freshness],
    reason,
    observationAge,
    // The tightest contract across the bound targets, because that is the one
    // the signal actually has to satisfy.
    maxObservationAgeSeconds: Math.min(...records.map((record) => record.maxObservationAgeSeconds)),
    substrateState,
    earliestObservedAt: observedTimes.length === records.length
      ? new Date(Math.min(...observedTimes)).toISOString()
      : null,
    latestObservedAt: observedTimes.length ? new Date(Math.max(...observedTimes)).toISOString() : null,
    targets: Object.freeze(records),
  });
}

/**
 * Evaluate probe freshness for every declared signal of one recipe.
 *
 * @param {Map|object} input.observations  latest observation per probe key
 * @param {object}     input.vocabulary    the recipe telemetry vocabulary
 * @param {boolean}    input.readOk        false when the probe store could not be read
 * @returns {{ signals: object[], byMetricKey: Map }}
 */
export function evaluateProbeFreshness({
  observations = new Map(),
  vocabulary = null,
  recipeKey = null,
  now = new Date(),
  readOk = true,
} = {}) {
  const nowMs = asMs(now) ?? Date.now();
  const key = String(recipeKey || vocabulary?.recipeKey || "");
  const signals = (Array.isArray(vocabulary?.healthSignals) ? vocabulary.healthSignals : [])
    .map((signal) => signalRecord({
      signal: { ...signal, recipeKey: key },
      observations,
      nowMs,
      readOk,
    }));
  return {
    signals: Object.freeze(signals),
    byMetricKey: new Map(signals.map((signal) => [signal.metricKey, signal])),
  };
}

/** A dependency this Verse rests on is failing RIGHT NOW, on a bounded observation. */
export function isCurrentlyUnavailable(record) {
  return record?.freshness === PROBE_FRESHNESS.FRESH
    && record?.substrateState === PROBE_OUTCOME.UNAVAILABLE;
}

/**
 * Every substrate this signal rests on answered AFTER the given instant.
 *
 * This is what lets a recovered dependency be reported as recovered without
 * waiting for a user to touch it — §10's first clause. It compares against the
 * EARLIEST bound observation, so a signal resting on three substrates is only
 * "proven reachable since" when all three are.
 */
export function provenReachableSince(record, instant) {
  if (record?.freshness !== PROBE_FRESHNESS.FRESH) return false;
  if (record?.substrateState === PROBE_OUTCOME.UNAVAILABLE) return false;
  const since = asMs(instant);
  const earliest = asMs(record?.earliestObservedAt);
  if (since == null || earliest == null) return false;
  return earliest > since;
}
