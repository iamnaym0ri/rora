// RORA CONTROL PLANE — Phase 2, Core L. THE OBSERVATION AND HEALTH CONTRACT.
//
// Phase 3 is implemented separately. §17 makes defining its interfaces MANDATORY
// here, and §36 says Phase 3 must not have to infer them from source code. So
// this file is a contract with an implementation of its own validators — Phase 3
// imports it and cannot drift from it, because `makeObservation` and
// `deriveHealth` refuse a shape they did not agree to.
//
// ─── WHAT IS ALREADY BUILT, AND WHY THIS DOES NOT REPLACE IT ────────────────
//
// Rora ALREADY has a working, disciplined health plane. §27 says do not replace
// it with a speculative new one, and it is right — `platformHeartbeat/` and
// `platformProbe/` are better than anything invented from scratch here:
//
//   · the heartbeat attests `at_least_one_instance` and refuses the stronger
//     reading out loud;
//   · the probe declares a per-target freshness window and names `stale` rather
//     than treating an old answer as current;
//   · `valueState.js` already forbids a `value` field on a failed read.
//
// This file is the NORMALIZATION LAYER over those, not a replacement. Its job
// is to give a Docker collector, a log collector and the existing probe runner
// ONE shape to publish in, so a correlation engine can compare them. Where a
// concept already exists, this file borrows the existing token rather than
// inventing a synonym: `available` / `degraded` / `unavailable` are spelled here
// exactly as `PROBE_OUTCOME` spells them.
//
// ─── UNKNOWN IS NOT HEALTHY, AND NEVER_OBSERVED IS NOT UNKNOWN ──────────────
//
// §35 requires the first. The second is Rora's own hard-won distinction, and
// Phase 1 already ships it in the readiness snapshot:
//
//   healthy         measured, and fine
//   degraded        measured, and worse than intended
//   unavailable     measured, and not answering
//   stale           measured, but too long ago to speak for now
//   never_observed  no measurement has EVER existed for this
//   unknown         a measurement should exist and could not be read
//
// The last two differ in what an operator should do. `never_observed` means go
// and build the collector. `unknown` means go and find out why the collector
// stopped. Collapsing them produces the readiness defect the recon found, one
// level up.

import { SOURCE_STATUS, getSystem, hasSystem } from "./systemRegistry.js";

/** How the observation was obtained. Mirrors the registry's declared mechanisms. */
export const COLLECTION_MECHANISM = Object.freeze({
  POLL: "poll",
  EVENT: "event",
  LOG: "log",
  HEARTBEAT: "heartbeat",
  PROBE: "probe",
  DERIVED: "derived",
});

/** What the observation is about. */
export const OBSERVATION_KIND = Object.freeze({
  /** The system answered, or did not. */
  REACHABILITY: "reachability",
  /** How long it took. */
  LATENCY: "latency",
  /** A count, a depth, a rate. */
  SATURATION: "saturation",
  /** An error or failure signal. */
  ERROR: "error",
  /** A version, a flag, a configuration fact. */
  CONFIGURATION: "configuration",
  /** "Something ran at this time." Says nothing about whether it worked. */
  LIVENESS: "liveness",
});

/** Six health states, and the two at the end are the ones people collapse. */
export const HEALTH_STATE = Object.freeze({
  HEALTHY: "healthy",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
  STALE: "stale",
  UNKNOWN: "unknown",
  NEVER_OBSERVED: "never_observed",
});

export const HEALTH_TEXT = Object.freeze({
  [HEALTH_STATE.HEALTHY]: "Measured within its freshness window and behaving as intended.",
  [HEALTH_STATE.DEGRADED]: "Measured and answering, but with weaker guarantees than intended.",
  [HEALTH_STATE.UNAVAILABLE]: "Measured within its freshness window and not answering.",
  [HEALTH_STATE.STALE]: "The most recent measurement is older than this source's freshness window and cannot speak for now.",
  [HEALTH_STATE.UNKNOWN]: "A measurement should exist for this system and could not be read.",
  [HEALTH_STATE.NEVER_OBSERVED]: "No measurement has ever been recorded for this system.",
});

/**
 * How much to trust a health state.
 *
 * A DERIVED health state — "Auth is probably degraded because Postgres is" — is
 * a different kind of claim from a measured one and must be renderable as such.
 * §17.2 asks for "confidence if derived"; this is that field, and `measured` is
 * its own value rather than a number, so nobody has to decide whether a direct
 * probe is 0.9 or 1.0.
 */
export const CONFIDENCE = Object.freeze({
  MEASURED: "measured",
  DERIVED_HIGH: "derived_high",
  DERIVED_LOW: "derived_low",
});

export class ObservationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ObservationError";
    this.code = code;
    this.status = 400;
  }
}

/**
 * THE OBSERVATION SHAPE Phase 3 publishes.
 *
 * Validated, not merely documented. Four refusals encode the contract:
 *
 *   1. an observation about an unregistered system is refused — a collector
 *      cannot invent a system the registry does not know, which is what keeps
 *      the registry authoritative rather than advisory;
 *   2. a source not declared by that system is refused — §17.3's "Phase 3 must
 *      be able to discover what it is expected to watch" has a converse:
 *      it may not watch things nobody declared;
 *   3. `healthImplication` must be a real health state or null. An observation
 *      is allowed to imply nothing; it is not allowed to imply a made-up state;
 *   4. `observedAt` must be a valid instant. `new Date(null)` is the epoch, and
 *      an epoch timestamp reads as "extremely stale" rather than "missing" —
 *      a trap this repository has already been caught by once.
 */
export function makeObservation({
  systemId,
  sourceId,
  mechanism,
  kind,
  observedAt,
  value = null,
  healthImplication = null,
  freshnessSeconds = null,
  evidenceRef = null,
  detail = null,
}) {
  if (!hasSystem(systemId)) {
    throw new ObservationError("observation_system_unknown", `Observation names unregistered system ${systemId}`);
  }
  const system = getSystem(systemId);
  const declared = system.observationSources.find((entry) => entry.sourceId === sourceId);
  if (!declared) {
    throw new ObservationError("observation_source_undeclared",
      `System ${systemId} declares no observation source ${sourceId}`);
  }
  if (!Object.values(COLLECTION_MECHANISM).includes(mechanism)) {
    throw new ObservationError("observation_mechanism_unknown", `Unknown collection mechanism ${mechanism}`);
  }
  if (!Object.values(OBSERVATION_KIND).includes(kind)) {
    throw new ObservationError("observation_kind_unknown", `Unknown observation kind ${kind}`);
  }
  if (healthImplication !== null && !Object.values(HEALTH_STATE).includes(healthImplication)) {
    throw new ObservationError("observation_health_unknown", `Unknown health implication ${healthImplication}`);
  }
  const at = observedAt instanceof Date ? observedAt : new Date(observedAt);
  if (observedAt === null || observedAt === undefined || Number.isNaN(at.getTime())) {
    throw new ObservationError("observation_timestamp_invalid",
      "observedAt must be a valid instant. A missing timestamp is not the epoch.");
  }

  return Object.freeze({
    systemId,
    sourceId,
    mechanism,
    kind,
    observedAt: at.toISOString(),
    value,
    healthImplication,
    freshnessSeconds: freshnessSeconds === null ? null : Math.max(1, Number(freshnessSeconds) || 0),
    evidenceRef,
    detail,
    sourceStatus: declared.status,
  });
}

/**
 * Fold observations about ONE system into a health answer.
 *
 * The order of the rules is the argument:
 *
 *   1. NO OBSERVATIONS AT ALL. Is the difference `never_observed` or `unknown`?
 *      The registry answers it: if the system declares an IMPLEMENTED source
 *      and nothing was read, something that should work did not — `unknown`. If
 *      every declared source is still `declared_for_phase_3`, then nothing was
 *      ever built to look — `never_observed`. Neither is `healthy`.
 *   2. STALENESS FIRST. An observation past its freshness window is withdrawn
 *      before its value is considered, so a healthy-looking measurement from an
 *      hour ago cannot outvote an unavailable one from a minute ago.
 *   3. WORST WINS among what remains.
 */
export function deriveHealth({ systemId, observations = [], now = new Date() }) {
  const system = getSystem(systemId);
  const at = now instanceof Date ? now : new Date(now);

  const implemented = system.observationSources.filter((s) => s.status === SOURCE_STATUS.IMPLEMENTED);

  if (!observations.length) {
    const state = implemented.length ? HEALTH_STATE.UNKNOWN : HEALTH_STATE.NEVER_OBSERVED;
    return health({
      systemId,
      state,
      reason: implemented.length ? "declared_sources_returned_nothing" : "no_collector_exists",
      observedAt: null,
      source: null,
      confidence: CONFIDENCE.MEASURED,
      basis: { declaredSources: system.observationSources.length, implementedSources: implemented.length },
    });
  }

  const fresh = [];
  const staleOnes = [];
  for (const observation of observations) {
    const ageSeconds = Math.max(0, Math.round((at.getTime() - new Date(observation.observedAt).getTime()) / 1000));
    const window = observation.freshnessSeconds;
    if (window !== null && ageSeconds > window) staleOnes.push({ observation, ageSeconds });
    else fresh.push({ observation, ageSeconds });
  }

  if (!fresh.length) {
    const newest = staleOnes.sort((a, b) => a.ageSeconds - b.ageSeconds)[0];
    return health({
      systemId,
      state: HEALTH_STATE.STALE,
      reason: "every_observation_past_its_freshness_window",
      observedAt: newest.observation.observedAt,
      source: newest.observation.sourceId,
      confidence: CONFIDENCE.MEASURED,
      basis: { ageSeconds: newest.ageSeconds, freshnessSeconds: newest.observation.freshnessSeconds },
    });
  }

  const precedence = [
    HEALTH_STATE.UNAVAILABLE,
    HEALTH_STATE.DEGRADED,
    HEALTH_STATE.UNKNOWN,
    HEALTH_STATE.NEVER_OBSERVED,
    HEALTH_STATE.HEALTHY,
  ];
  for (const state of precedence) {
    const hit = fresh.find(({ observation }) => observation.healthImplication === state);
    if (hit) {
      // A fresh unavailable/degraded measurement is stronger than an older
      // missing source. Otherwise stale evidence outranks a reassuring healthy
      // sample from a different source: a system is not wholly healthy when
      // one of the collectors expected to speak for it has fallen silent.
      if (state === HEALTH_STATE.UNKNOWN || state === HEALTH_STATE.NEVER_OBSERVED || state === HEALTH_STATE.HEALTHY) {
        if (staleOnes.length) {
          const newestStale = staleOnes.sort((a, b) => a.ageSeconds - b.ageSeconds)[0];
          return health({
            systemId,
            state: HEALTH_STATE.STALE,
            reason: "one_or_more_sources_past_freshness_window",
            observedAt: newestStale.observation.observedAt,
            source: newestStale.observation.sourceId,
            confidence: CONFIDENCE.MEASURED,
            basis: { staleSources: staleOnes.length, freshSources: fresh.length },
          });
        }
      }
      return health({
        systemId,
        state,
        reason: `observed_${state}`,
        observedAt: hit.observation.observedAt,
        source: hit.observation.sourceId,
        confidence: CONFIDENCE.MEASURED,
        basis: { ageSeconds: hit.ageSeconds, kind: hit.observation.kind, value: hit.observation.value },
      });
    }
  }

  // Fresh observations that imply nothing about health. Common and correct: a
  // latency sample is a measurement, not a verdict.
  return health({
    systemId,
    state: HEALTH_STATE.UNKNOWN,
    reason: "observations_carry_no_health_implication",
    observedAt: fresh[0].observation.observedAt,
    source: fresh[0].observation.sourceId,
    confidence: CONFIDENCE.MEASURED,
    basis: { freshObservations: fresh.length },
  });
}

/** The health envelope. Every field §17.2 asks for, and none of them optional. */
export function health({ systemId, state, reason, observedAt, source, confidence, validUntil = null, basis = null }) {
  if (!Object.values(HEALTH_STATE).includes(state)) {
    throw new ObservationError("health_state_unknown", `Unknown health state ${state}`);
  }
  if (!Object.values(CONFIDENCE).includes(confidence)) {
    throw new ObservationError("health_confidence_unknown", `Unknown confidence ${confidence}`);
  }
  return Object.freeze({
    systemId,
    state,
    text: HEALTH_TEXT[state],
    reason,
    observedAt: observedAt || null,
    validUntil,
    source: source || null,
    confidence,
    basis: basis || null,
  });
}

/**
 * CORE P's payoff, expressed as data rather than diagnosis.
 *
 * Given a set of systems currently reported unhealthy, return the dependency
 * closure they share. Phase 3 may then ask the intelligence layer whether the
 * shared dependency EXPLAINS the pattern — but the set arithmetic is
 * deterministic and belongs here, not in a model. §19.1: use deterministic
 * computation when the answer is deterministic.
 */
export function correlateUnhealthy(healthList, { commonDependencies }) {
  const unhealthy = healthList.filter((entry) =>
    [HEALTH_STATE.UNAVAILABLE, HEALTH_STATE.DEGRADED].includes(entry.state));
  if (unhealthy.length < 2) {
    return { correlated: false, reason: "fewer_than_two_unhealthy_systems", shared: [], systems: unhealthy.map((e) => e.systemId) };
  }
  const shared = commonDependencies(unhealthy.map((entry) => entry.systemId));
  return {
    correlated: shared.length > 0,
    reason: shared.length ? "shared_dependency_present" : "no_shared_dependency",
    shared: shared.map((system) => system.systemId),
    systems: unhealthy.map((entry) => entry.systemId),
  };
}
