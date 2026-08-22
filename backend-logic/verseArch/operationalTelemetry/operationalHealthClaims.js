// COMMAND PANEL V2 — Phase 7.1 §6. The anomaly rules.
//
// THREE rules, and the fourth is deliberately absent.
//
// ─── WHY THIS FOLLOWS 5d'S SHAPE ────────────────────────────────────────────
//
// These are CLAIMS, not measurements. Phase 7's four facts say what the stored
// rows contain; a claim says something is WRONG, which is a different kind of
// assertion and needs a different discipline. 5d built that discipline for the
// interpretation layer and it transfers unchanged:
//
//   * the closed vocabulary is TOKENS. A rule can only ever say one of the
//     things enumerated in CLAIM_TOKEN;
//   * the PROSE lives in the declaration below, chosen by token. No sentence is
//     assembled at runtime, so no sentence can say something nobody wrote;
//   * every number a claim rests on is a SIBLING three-state value naming its
//     exact window, so "why does it say that" is answerable from stored rows;
//   * SILENCE IS THE COMMON CASE, and the status token says why it is silent.
//     A surface that always says something has learned to say nothing.
//
// ─── WHY `expected_signal_absent` IS NOT HERE ───────────────────────────────
//
// Phase 7 proposed it and recommended dropping it, and the reasoning survives
// the heartbeat rather than being answered by it. A heartbeat attests that the
// OBSERVER PROCESS ran. It cannot manufacture expected Verse traffic. A Verse
// that is genuinely quiet and a Verse whose reporter stopped produce the same
// absence, and no amount of platform coverage separates them without a declared
// expected cadence or a scheduled per-signal probe — which is a different
// product. Building it anyway would mean telling owners their Verse is broken
// because nobody posted over a holiday.
//
// ─── AND WHY THERE IS NO SCORE ──────────────────────────────────────────────
//
// §5.2. The owner accepted Phase 7's recommendation against a scalar. Severity,
// volume and a stale dependency state do not collapse into one number without
// losing what makes each actionable. Nothing here computes one, and the
// projection says so in a field rather than only in prose.

import { okValue, unavailableValue } from "../../roraArch/contracts/valueState.js";
import {
  COVERAGE_ATTESTATION,
} from "../platformHeartbeat/platformHeartbeatContract.js";
import {
  isCurrentlyUnavailable,
  provenReachableSince,
} from "../platformProbe/platformProbeFreshness.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The closed vocabulary. A rule can say one of these and nothing else. */
export const CLAIM_TOKEN = Object.freeze({
  DEPENDENCY_LAST_OBSERVED_UNAVAILABLE: "dependency_last_observed_unavailable",
  WRITE_FAILURE_RATE_ELEVATED: "write_failure_rate_elevated",
  READ_DEGRADATION_RATE_ELEVATED: "read_degradation_rate_elevated",
  // PHASE 7.2 §3.4 — THE FOURTH RULE, AND THE ONLY ONE ALLOWED TO SAY "NOW".
  //
  // Phase 7 forbade the word `active` "until a freshness or probe contract
  // exists". It exists, and this is the one rule that rests on it. Every other
  // rule in this file rests on TRAFFIC, which arrives when a user happens to
  // arrive; this one rests on a check that ran on a clock, within a declared
  // maximum observation age, whether anybody visited or not.
  //
  // Its wording may therefore be stronger than R1's — and its SCOPE is weaker,
  // which is the trade and which its own false positive states out loud.
  DEPENDENCY_PROBE_UNAVAILABLE: "dependency_probe_unavailable",
});

/**
 * PHASE 7.2 §3.4 — why a rule that WOULD have stood does not.
 *
 * Not a silence status: the rule was evaluated, it matched its own condition,
 * and a BETTER-INFORMED observation contradicted it. That is a different event
 * from "we could not check", and an owner who is shown the R1 claim after the
 * substrate demonstrably recovered has been told something that is no longer
 * true. It lands in `withheld` — which the panel renders by name — so the
 * suppression is visible rather than silent.
 */
export const WITHHELD_REASON = Object.freeze({
  SUPERSEDED_BY_FRESH_PROBE: "superseded_by_fresh_probe",
});

/** Why the surface is silent. Silence with a reason, never silence alone. */
export const CLAIM_STATUS = Object.freeze({
  CLAIMS: "claims",
  NOTHING_UNUSUAL: "nothing_unusual",
  INSUFFICIENT_HISTORY: "insufficient_history",
  COVERAGE_UNATTESTED: "coverage_unattested",
  NO_OBSERVATIONS: "no_observations",
  READ_FAILED: "read_failed",
});

export const CLAIM_STATUS_TEXT = Object.freeze({
  [CLAIM_STATUS.CLAIMS]: "One or more rules currently stand. Each names the rows it rests on.",
  [CLAIM_STATUS.NOTHING_UNUSUAL]: "Every rule was evaluated and none stands. This Verse is behaving normally against its own retained history.",
  [CLAIM_STATUS.INSUFFICIENT_HISTORY]: "The rate rules need 35 heartbeat-covered days of this Verse's own history before they may speak. That history does not exist yet.",
  [CLAIM_STATUS.COVERAGE_UNATTESTED]: "Platform coverage for this window is unknown, so every rule that depends on it is withdrawn rather than evaluated against gaps.",
  [CLAIM_STATUS.NO_OBSERVATIONS]: "No health observations are retained for this Verse, so there is nothing for a rule to be about.",
  [CLAIM_STATUS.READ_FAILED]: "The source rows could not be read, so no rule was evaluated.",
});

/** Minimum covered days of a Verse's own history before a rate rule may speak. Phase 7's number. */
export const BASELINE_DAYS = 35;

export const THRESHOLD = Object.freeze({
  WRITE: Object.freeze({
    windowKey: "24h",
    windowMs: DAY_MS,
    minFailed: 5,
    minObserved: 20,
    minRate: 0.20,
    baselineMultiple: 2,
    baselinePoints: 0.10,
  }),
  READ: Object.freeze({
    windowKey: "1h",
    windowMs: HOUR_MS,
    minDegraded: 5,
    minObserved: 20,
    minRate: 0.20,
    baselineMultiple: 2,
    baselinePoints: 0.10,
  }),
});

/**
 * The declaration. Prose here, chosen by token — never assembled at runtime.
 *
 * `falsePositive` is a first-class member rather than a comment because §6 says
 * "Each rule reports its own most likely false positive WHERE AN OWNER CAN SEE
 * IT". A caveat that lives only in a report is a caveat the person acting on
 * the claim never reads.
 */
export const HEALTH_CLAIM_DECLARATION = Object.freeze({
  // PHASE 7.2 — 2, because a fourth rule exists and because R1's text now
  // depends on a fact (probe freshness) that did not exist at version 1.
  version: 2,
  claims: Object.freeze([
    Object.freeze({
      token: CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE,
      label: "A dependency was last observed unavailable",
      category: "state",
      // The wording is load-bearing. Phase 7: do NOT call it active until a
      // freshness or probe contract exists. "Last observed unavailable" is
      // exactly what the data supports and exactly what this says.
      text: "The most recent retained observation of at least one declared dependency recorded it as unavailable. Nothing has been observed to succeed against it since.",
      falsePositive: "A dependency that recovered can stay in this state indefinitely: the last observation is only replaced when a later request actually touches that dependency. On a quiet Verse, an outage that ended weeks ago still reads as the latest observation.",
      requiresCoverage: false,
      requiresBaseline: false,
      about: Object.freeze({ field: "current_unavailable", grain: "hour", coordinateKind: "verse", coordinateKey: "all" }),
    }),
    Object.freeze({
      token: CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED,
      label: "Write failures are elevated for this Verse",
      category: "rate",
      text: "In the last 24 hours, a materially higher share of observed writes failed than in this Verse's own recent covered history.",
      falsePositive: "A low-volume burst, a deployment or client retry storm, or a deliberate maintenance window all produce this shape. The rule compares only against this Verse's own past, so a genuine change in how the Verse is used can raise it once and then settle.",
      requiresCoverage: true,
      requiresBaseline: true,
      about: Object.freeze({ field: "failed", grain: "hour", coordinateKind: "verse", coordinateKey: "all" }),
    }),
    Object.freeze({
      token: CLAIM_TOKEN.READ_DEGRADATION_RATE_ELEVATED,
      label: "Read degradation is elevated for this Verse",
      category: "rate",
      text: "In the current UTC hour, a materially higher share of observed reads was degraded than in this Verse's own recent covered history.",
      falsePositive: "One shared dependency outage duplicates its evidence across every route and every retry that touched it, so a single underlying fault can present as broad read degradation rather than as the one thing that broke.",
      requiresCoverage: true,
      requiresBaseline: true,
      about: Object.freeze({ field: "degraded", grain: "hour", coordinateKind: "verse", coordinateKey: "all" }),
    }),
    Object.freeze({
      token: CLAIM_TOKEN.DEPENDENCY_PROBE_UNAVAILABLE,
      label: "A scheduled check of a dependency is failing",
      category: "state",
      // THE WORDING FOLLOWS THE FRESHNESS FACT RATHER THAN LEADING IT — §8.
      //
      // It says "as of the most recent scheduled check" and it says how long
      // ago that was, because that is exactly what the evidence supports and no
      // more. The rule cannot even be evaluated unless every substrate the
      // signal rests on was checked within its declared maximum observation
      // age, so the tense is earned rather than asserted.
      text: "As of the most recent scheduled check, at least one shared substrate this Verse's declared dependency rests on did not answer. The check runs on a fixed clock, so this does not depend on anyone having visited the Verse.",
      falsePositive: "The check reaches the SHARED substrate, not this Verse's own path: a substrate that refuses a scheduled check can still be serving this Verse's existing signed URLs, and one that answers can still fail for this Verse's particular content or permissions. It is also platform-wide, so every Verse resting on the same substrate will report it at once — one incident, not many.",
      requiresCoverage: false,
      requiresBaseline: false,
      requiresProbeFreshness: true,
      about: Object.freeze({ field: "outcome", grain: "probe_observation", scope: "platform" }),
    }),
  ]),
});

const DECLARATION_BY_TOKEN = new Map(HEALTH_CLAIM_DECLARATION.claims.map((claim) => [claim.token, claim]));

// ─── helpers ────────────────────────────────────────────────────────────────

function asDate(value, fallback = null) {
  if (value == null || value === "") return fallback;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : fallback;
}

function aggregateNumber(row, field) {
  const value = row?.aggregate?.[field];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function utcDayKey(instant) {
  const date = asDate(instant);
  return date ? date.toISOString().slice(0, 10) : null;
}

/**
 * Sum one aggregate field over rows, refusing to sum around an unavailable row.
 *
 * Returns `null` for "cannot be summed" rather than a smaller number. Phase 7's
 * rule, and the reason it exists: an unavailable bucket that silently
 * contributes zero turns an outage into a quiet hour, which is the defect the
 * whole three-state contract was written to prevent.
 */
function strictSum(rows, field) {
  let total = 0;
  for (const row of rows) {
    if (row.value_state !== "ok") return null;
    const value = aggregateNumber(row, field);
    if (value == null) return null;
    total += value;
  }
  return total;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function evidence(key, label, envelope, window, extra = {}) {
  return Object.freeze({ key, label, envelope, window: Object.freeze({ ...window }), ...extra });
}

function standing({ token, evidenceRows, window, extra = {} }) {
  const declaration = DECLARATION_BY_TOKEN.get(token);
  return Object.freeze({
    token,
    label: declaration.label,
    category: declaration.category,
    // Prose carried FROM the declaration, never composed here.
    text: declaration.text,
    falsePositive: declaration.falsePositive,
    about: declaration.about,
    window: Object.freeze({ ...window }),
    evidence: Object.freeze(evidenceRows),
    ...extra,
  });
}

/**
 * The per-day failure/degradation rate baseline over this Verse's own covered
 * history.
 *
 * A day contributes ONLY when the heartbeat attests it completely. That is the
 * whole reason the heartbeat exists: an uncovered day with no failures is not a
 * good day, it is an unobserved one, and averaging it in as 0% would drag the
 * baseline down and make the next real incident look normal.
 *
 * Returns `{ ok, median, days }` or `{ ok: false, reason }`.
 */
export function buildRateBaseline({ rows, numeratorField, now, coveredDays, baselineDays = BASELINE_DAYS }) {
  const today = utcDayKey(now);
  const perDay = new Map();
  const earliest = new Date(asDate(now).getTime() - (baselineDays + 1) * DAY_MS).getTime();

  for (const row of rows) {
    const bucket = asDate(row.bucket_start);
    if (!bucket || bucket.getTime() < earliest) continue;
    const day = utcDayKey(bucket);
    if (!day || day === today) continue;            // the current day is excluded by design
    if (!coveredDays.has(day)) continue;            // and so is any day the heartbeat cannot attest
    if (!perDay.has(day)) perDay.set(day, []);
    perDay.get(day).push(row);
  }

  const rates = [];
  for (const [, dayRows] of perDay) {
    const numerator = strictSum(dayRows, numeratorField);
    const denominator = strictSum(dayRows, "events");
    // A day whose rows cannot be summed is dropped rather than counted as 0%.
    if (numerator == null || denominator == null || denominator <= 0) continue;
    rates.push(numerator / denominator);
  }

  if (rates.length < baselineDays) {
    return { ok: false, reason: "insufficient_history", days: rates.length, required: baselineDays };
  }
  return { ok: true, median: median(rates), days: rates.length };
}

/**
 * Evaluate every rule. Returns `{ status, statusText, claims, evaluated }`.
 *
 * `claims` is EMPTY on a Verse behaving normally, and `status` says which kind
 * of nothing this is.
 */
export function evaluateOperationalHealthClaims({
  rows = [],
  vocabulary,
  now = new Date(),
  coverage = null,
  coveredDays = new Set(),
  currentHourCoverage = null,
  readReason = null,
  // PHASE 7.2 §3.4 — `{ readOk, signals, byMetricKey }` from
  // `readProbeFreshness`. ABSENT IS THE DEFAULT AND MEANS "no probe evidence",
  // which is why every pre-7.2 caller of this function keeps its exact previous
  // behaviour: nothing is superseded, and R4 cannot stand.
  probes = null,
} = {}) {
  const at = asDate(now, new Date());
  const signals = Array.isArray(vocabulary?.healthSignals) ? vocabulary.healthSignals : [];
  const metricKeyFor = (signal) => `health.${signal.key}`;

  const silent = (status, extra = {}) => Object.freeze({
    version: HEALTH_CLAIM_DECLARATION.version,
    status,
    statusText: CLAIM_STATUS_TEXT[status],
    claims: Object.freeze([]),
    scoreBuilt: false,
    ...extra,
  });

  if (readReason) return silent(CLAIM_STATUS.READ_FAILED, { readReason });

  const claims = [];
  const withheld = [];
  const probeByMetricKey = probes?.byMetricKey instanceof Map
    ? probes.byMetricKey
    : new Map((Array.isArray(probes?.signals) ? probes.signals : []).map((record) => [record.metricKey, record]));

  // ── R4 — the only rule that survives an empty Verse ───────────────────────
  //
  // It is evaluated BEFORE the no-observations short circuit, and that ordering
  // is the point of the whole phase. §0.2's first consequence was "a quiet Verse
  // and a broken Verse look identical", and a Verse with zero retained health
  // rows is the quietest one there is. Every traffic-derived rule below has
  // nothing to be about; a scheduled check does not need anyone to have visited.
  //
  // The cost is stated in the declaration's own `falsePositive`: this is
  // PLATFORM-WIDE, so a storage outage raises it on every Verse resting on that
  // storage at once. That is one incident reported many times, which is true —
  // and the alternative, staying silent on a quiet Verse during a real outage,
  // is the defect this phase exists to close.
  const dependencySignalsForProbe = signals.filter((signal) => signal.kind === "dependency");
  const failingProbes = dependencySignalsForProbe
    .map((signal) => probeByMetricKey.get(metricKeyFor(signal)))
    .filter((record) => isCurrentlyUnavailable(record));
  if (failingProbes.length > 0) {
    const probeWindow = Object.freeze({
      key: "latest_scheduled_check",
      from: failingProbes.map((record) => record.earliestObservedAt).sort()[0] ?? null,
      to: at.toISOString(),
    });
    const failedTargets = failingProbes.flatMap((record) => record.targets
      .filter((target) => target.outcome === "unavailable")
      .map((target) => target.probeKey));
    const ages = failingProbes
      .map((record) => (record.observationAge?.state === "ok" ? record.observationAge.value : null))
      .filter((age) => age != null);
    claims.push(standing({
      token: CLAIM_TOKEN.DEPENDENCY_PROBE_UNAVAILABLE,
      window: probeWindow,
      evidenceRows: [
        evidence("declared_dependencies_failing_a_check",
          "Declared dependencies whose shared substrate did not answer its scheduled check",
          okValue(failingProbes.length), probeWindow,
          { metricKeys: Object.freeze(failingProbes.map((record) => record.metricKey)) }),
        evidence("substrates_not_answering", "Shared substrates that did not answer",
          okValue(new Set(failedTargets).size), probeWindow,
          { probeKeys: Object.freeze([...new Set(failedTargets)]) }),
        // The freshness fact the wording rests on, carried WITH the claim so the
        // tense is auditable rather than trusted.
        evidence("observation_age_seconds", "How old the observation this rests on is",
          ages.length ? okValue(Math.max(...ages)) : unavailableValue("not_computed"), probeWindow),
        evidence("max_observation_age_seconds",
          "The declared maximum age an observation may have before this rule is withdrawn",
          okValue(Math.min(...failingProbes.map((record) => record.maxObservationAgeSeconds))), probeWindow),
      ],
      extra: {
        claim: failingProbes[0].claim,
        claimText: failingProbes[0].claimText,
        observations: Object.freeze(failingProbes.map((record) => Object.freeze({
          metricKey: record.metricKey,
          observedAt: record.latestObservedAt,
          substrateState: record.substrateState,
        }))),
      },
    }));
  }

  if (rows.length === 0) {
    // Still no traffic-derived rule to evaluate. If R4 stands, say so; if not,
    // the answer is the one 7.1 gave and it is unchanged.
    if (claims.length === 0) return silent(CLAIM_STATUS.NO_OBSERVATIONS);
    return Object.freeze({
      version: HEALTH_CLAIM_DECLARATION.version,
      status: CLAIM_STATUS.CLAIMS,
      statusText: CLAIM_STATUS_TEXT[CLAIM_STATUS.CLAIMS],
      claims: Object.freeze(claims),
      withheld: Object.freeze(withheld),
      scoreBuilt: false,
    });
  }

  // ── R1 — the latest dependency transition. No coverage gate, and that is a
  //    decision rather than an omission: this is a STORED FACT about the latest
  //    retained observation, not a rate computed over an interval, so a gap in
  //    platform coverage cannot make it wrong. It can make it STALE, which is
  //    exactly what the declaration's `falsePositive` tells the owner.
  const dependencySignals = signals.filter((signal) => signal.kind === "dependency");
  const unavailableDependencies = [];
  let dependencyReadable = dependencySignals.length > 0;
  for (const signal of dependencySignals) {
    const latest = rows
      .filter((row) => row.metric_key === metricKeyFor(signal))
      .sort((left, right) => (asDate(right.last_event_at || right.bucket_start, new Date(0)).getTime())
        - (asDate(left.last_event_at || left.bucket_start, new Date(0)).getTime()))[0];
    if (!latest) continue;
    if (latest.value_state !== "ok") { dependencyReadable = false; continue; }
    if (aggregateNumber(latest, "current_unavailable") === 1) {
      unavailableDependencies.push({
        metricKey: latest.metric_key,
        observedAt: latest.last_event_at || latest.bucket_start,
      });
    }
  }
  // ── §3.4 / §10 — A RECOVERED DEPENDENCY IS REPORTED AS RECOVERED ─────────
  //
  // This is the defect the freshness contract exists to close, and it is
  // closed HERE rather than in the probe plane, because the probe plane cannot
  // know what the traffic observation said.
  //
  // R1 rests on the latest TRAFFIC observation, which is only replaced when a
  // user happens to touch the dependency again. On a quiet Verse an outage that
  // ended weeks ago still reads as the latest observation — the rule's own
  // stated false positive. A scheduled check that ran AFTER that observation,
  // within its declared maximum age, and got an answer, is strictly
  // better-informed evidence about the same substrate.
  //
  // It is WITHHELD rather than silently dropped. `withheld` is rendered by name
  // in the panel, so an owner sees "dependency_last_observed_unavailable —
  // superseded by fresh probe" and can tell the difference between a rule that
  // had nothing to say and one that was contradicted.
  //
  // The comparison is deliberately conservative: `provenReachableSince` uses the
  // EARLIEST bound observation, so a dependency resting on three substrates is
  // only superseded when all three answered after the traffic observation.
  const supersededDependencies = [];
  const standingDependencies = [];
  for (const item of unavailableDependencies) {
    const probeRecord = probeByMetricKey.get(item.metricKey);
    if (provenReachableSince(probeRecord, item.observedAt)) {
      supersededDependencies.push({ ...item, supersededAt: probeRecord.earliestObservedAt });
    } else {
      standingDependencies.push(item);
    }
  }
  if (dependencyReadable && unavailableDependencies.length > 0 && standingDependencies.length === 0) {
    withheld.push({
      token: CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE,
      reason: WITHHELD_REASON.SUPERSEDED_BY_FRESH_PROBE,
      detail: `a scheduled check reached every affected substrate at ${supersededDependencies
        .map((item) => item.supersededAt).sort().slice(-1)[0]}`,
    });
  }
  if (dependencyReadable && standingDependencies.length > 0) {
    const observedAt = standingDependencies
      .map((item) => asDate(item.observedAt, new Date(0)).getTime())
      .sort((left, right) => right - left)[0];
    const retained = Object.freeze({ key: "retained_history", from: null, to: at.toISOString() });
    claims.push(standing({
      token: CLAIM_TOKEN.DEPENDENCY_LAST_OBSERVED_UNAVAILABLE,
      window: retained,
      evidenceRows: [
        evidence("dependencies_last_observed_unavailable", "Declared dependencies whose latest retained observation was unavailable",
          okValue(standingDependencies.length), retained,
          { metricKeys: Object.freeze(standingDependencies.map((item) => item.metricKey)) }),
        evidence("last_observed_at", "When that observation was made",
          okValue(observedAt), retained),
        evidence("observation_age_seconds", "How old that observation is",
          okValue(Math.max(0, Math.round((at.getTime() - observedAt) / 1000))), retained),
      ],
      extra: {
        observations: Object.freeze(standingDependencies),
        // Named on the claim so a partial supersession is legible: two
        // dependencies were flagged, a check cleared one, this is about the
        // other.
        supersededByProbe: Object.freeze(supersededDependencies.map((item) => item.metricKey)),
      },
    }));
  }

  // ── R2/R3 — the rate rules. Both are WITHHELD, not evaluated leniently, when
  //    coverage is unattested. §4.5: "every rule requiring coverage is
  //    withdrawn."
  const coverageAttested = coverage?.attestation === COVERAGE_ATTESTATION.COMPLETE;

  const rateRule = ({ token, kind, numeratorField, threshold, minNumerator, windowCoverage }) => {
    const declaration = DECLARATION_BY_TOKEN.get(token);
    const kindSignals = signals.filter((signal) => signal.kind === kind);
    const metricKeys = kindSignals.map(metricKeyFor);
    if (kindSignals.length === 0) return;

    if (declaration.requiresCoverage && windowCoverage?.attestation !== COVERAGE_ATTESTATION.COMPLETE) {
      withheld.push({ token, reason: CLAIM_STATUS.COVERAGE_UNATTESTED, detail: windowCoverage?.envelope?.reason ?? null });
      return;
    }

    const from = at.getTime() - threshold.windowMs;
    // The read window is aligned to the UTC hour the rows are bucketed at, so a
    // 1h rule reads the CURRENT hour rather than a sliding 60 minutes that
    // straddles two buckets and double-counts neither correctly.
    const alignedFrom = threshold.windowMs === HOUR_MS
      ? Math.floor(at.getTime() / HOUR_MS) * HOUR_MS
      : from;
    const windowRows = rows.filter((row) => {
      if (!metricKeys.includes(row.metric_key)) return false;
      const bucket = asDate(row.bucket_start);
      return bucket != null && bucket.getTime() >= alignedFrom;
    });
    const window = Object.freeze({
      key: threshold.windowKey,
      from: new Date(alignedFrom).toISOString(),
      to: at.toISOString(),
    });

    const numerator = strictSum(windowRows, numeratorField);
    const denominator = strictSum(windowRows, "events");
    if (numerator == null || denominator == null) {
      withheld.push({ token, reason: "not_computed" });
      return;
    }

    const baseline = buildRateBaseline({
      rows: rows.filter((row) => metricKeys.includes(row.metric_key)),
      numeratorField,
      now: at,
      coveredDays,
    });
    if (declaration.requiresBaseline && !baseline.ok) {
      withheld.push({ token, reason: CLAIM_STATUS.INSUFFICIENT_HISTORY, detail: `${baseline.days}/${baseline.required} covered days` });
      return;
    }

    // Volume floors first. Below them the rate is noise, and a rule that speaks
    // about 1 failure in 2 requests is a rule owners learn to ignore.
    if (numerator < minNumerator || denominator < threshold.minObserved) return;
    const rate = denominator > 0 ? numerator / denominator : 0;
    if (rate < threshold.minRate) return;
    const floor = Math.max(baseline.median * threshold.baselineMultiple, baseline.median + threshold.baselinePoints);
    if (rate < floor) return;

    claims.push(standing({
      token,
      window,
      evidenceRows: [
        evidence(`${kind}_observed`, kind === "write" ? "Observed writes in the window" : "Observed reads in the window",
          okValue(denominator), window, { metricKeys: Object.freeze([...metricKeys]), field: "events" }),
        evidence(`${kind}_${numeratorField}`, kind === "write" ? "Failed writes in the window" : "Degraded reads in the window",
          okValue(numerator), window, { metricKeys: Object.freeze([...metricKeys]), field: numeratorField }),
        evidence("rate_percent", "Share of observed operations in the window",
          okValue(Math.round(rate * 1000) / 10), window),
        evidence("baseline_rate_percent", `Median daily share over ${baseline.days} heartbeat-covered days before today`,
          okValue(Math.round(baseline.median * 1000) / 10),
          Object.freeze({ key: "baseline", from: new Date(at.getTime() - BASELINE_DAYS * DAY_MS).toISOString(), to: at.toISOString() })),
        evidence("baseline_days", "Heartbeat-covered days in the baseline",
          okValue(baseline.days),
          Object.freeze({ key: "baseline", from: new Date(at.getTime() - BASELINE_DAYS * DAY_MS).toISOString(), to: at.toISOString() })),
        evidence("threshold_rate_percent", "The share this had to exceed before the rule could speak",
          okValue(Math.round(floor * 1000) / 10), window),
      ],
    }));
  };

  rateRule({
    token: CLAIM_TOKEN.WRITE_FAILURE_RATE_ELEVATED,
    kind: "write",
    numeratorField: "failed",
    threshold: THRESHOLD.WRITE,
    minNumerator: THRESHOLD.WRITE.minFailed,
    windowCoverage: coverage,
  });
  rateRule({
    token: CLAIM_TOKEN.READ_DEGRADATION_RATE_ELEVATED,
    kind: "read",
    numeratorField: "degraded",
    threshold: THRESHOLD.READ,
    minNumerator: THRESHOLD.READ.minDegraded,
    // §6: "with complete current-hour coverage" — a DIFFERENT window from the
    // selected one, so it gets its own attestation rather than borrowing.
    windowCoverage: currentHourCoverage,
  });

  if (claims.length > 0) {
    return Object.freeze({
      version: HEALTH_CLAIM_DECLARATION.version,
      status: CLAIM_STATUS.CLAIMS,
      statusText: CLAIM_STATUS_TEXT[CLAIM_STATUS.CLAIMS],
      claims: Object.freeze(claims),
      withheld: Object.freeze(withheld),
      scoreBuilt: false,
    });
  }

  // Silence, with the reason. The order matters: an owner told "nothing
  // unusual" when the truth is "we could not check" has been misled, so the
  // weaker statuses win.
  const status = withheld.some((item) => item.reason === CLAIM_STATUS.COVERAGE_UNATTESTED)
    ? CLAIM_STATUS.COVERAGE_UNATTESTED
    : withheld.some((item) => item.reason === CLAIM_STATUS.INSUFFICIENT_HISTORY)
      ? CLAIM_STATUS.INSUFFICIENT_HISTORY
      : CLAIM_STATUS.NOTHING_UNUSUAL;
  return Object.freeze({
    version: HEALTH_CLAIM_DECLARATION.version,
    status,
    statusText: CLAIM_STATUS_TEXT[status],
    claims: Object.freeze([]),
    withheld: Object.freeze(withheld),
    scoreBuilt: false,
    coverageAttested,
  });
}
