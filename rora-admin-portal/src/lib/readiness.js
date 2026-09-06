// PLATFORM READINESS — one vocabulary, one state model.
//
// R3 / F-29. The screen had 8 panels and ~45 rows of uniform weight, no
// roll-up, and no way to see only what was wrong. Worse, the same KIND of fact
// got three renderings on one page: a green `YES` badge, a bare internal token
// (`in_memory`, `shared_db`, `redis_unconfigured`, `full`), and a latency
// string. An operator opening this screen during an incident had to read all
// forty-five rows and know the enum vocabulary to find the one that mattered.
//
// This module turns every row into the same shape — a state, a plain-language
// value, and the reason behind it — so the screen can sort by severity, roll
// the states up into a verdict, and hide what is fine.

/**
 * The five states a readiness row can be in, in order of how much they demand.
 *
 * `unknown` sits ABOVE `ok` deliberately: a check that could not run is not a
 * passing check, and this pass's rule throughout is that an unavailable answer
 * never renders as a good one.
 */
export const READINESS_STATES = Object.freeze({
  failed: { rank: 0, tone: "danger", label: "Failed" },
  degraded: { rank: 1, tone: "warning", label: "Degraded" },
  unknown: { rank: 2, tone: "warning", label: "Unknown" },
  ok: { rank: 3, tone: "accent", label: "OK" },
  info: { rank: 4, tone: "neutral", label: "Info" },
});

export function stateRank(state) {
  return READINESS_STATES[state]?.rank ?? READINESS_STATES.info.rank;
}

export function stateTone(state) {
  return READINESS_STATES[state]?.tone || "neutral";
}

/**
 * The internal enums the readiness endpoint emits, in the words an operator
 * would use, with the state each one implies.
 *
 * These strings were previously printed verbatim. `shared_db` is fine and
 * `in_memory` is a single-instance-only fallback, and nothing on screen said
 * which was which — they were both grey tokens in the same column.
 */
const PROTECTION_VOCABULARY = {
  shared_redis: { state: "ok", label: "Shared Redis", detail: "Enforced across every instance." },
  shared_db: { state: "ok", label: "Shared database", detail: "Durable and shared across every instance." },
  shared: { state: "ok", label: "Shared", detail: "Visible to every instance." },
  in_memory: {
    state: "degraded",
    label: "In-memory (this instance only)",
    detail: "Survives neither a restart nor a second instance. Safe for one process; not for a scaled deployment.",
  },
  redis_unconfigured: {
    state: "degraded",
    label: "Redis not configured",
    detail: "Falling back to an in-process store. Limits are per-instance, so a scaled deployment enforces them N times over.",
  },
  redis_unavailable: {
    state: "failed",
    label: "Redis unreachable",
    detail: "Configured but not answering. The fallback is in-process and per-instance.",
  },
  full: { state: "ok", label: "Full", detail: "Every form is parsed." },
  partial: { state: "degraded", label: "Partial", detail: "Some forms are not parsed and will not match." },
  none: { state: "failed", label: "None", detail: "Not parsed at all." },
  missing: { state: "failed", label: "Missing", detail: "Not present." },
};

/** A protection-mode enum as a readiness row. Unknown tokens stay visible. */
export function describeProtection(value) {
  if (value === null || value === undefined || value === "") {
    return { state: "unknown", text: "not reported", detail: "The readiness snapshot did not include this field." };
  }
  const known = PROTECTION_VOCABULARY[value];
  if (known) return { state: known.state, text: known.label, detail: known.detail };
  // An enum this build does not know about is shown verbatim rather than
  // hidden or guessed at — but it is marked unknown, not OK.
  return { state: "unknown", text: String(value), detail: "This portal build does not have a description for this value." };
}

/**
 * An availability-wrapped observation as a readiness row.
 *
 * The endpoint answers `{ status, value, reason }` where status is
 * `available` / `stale` / `unavailable`. The `reason` was computed, sent, and
 * thrown away by the old rendering (F-22); it is the detail here.
 */
const BY_DESIGN_STATUSES = new Set(["configured_not_probed", "never_observed", "not_applicable"]);

export function describeObservation(observation, {
  select = (value) => value,
  format = (value) => (value === null || value === undefined ? "—" : String(value)),
  okState = "info",
} = {}) {
  if (!observation) {
    return { state: "unknown", text: "not reported", detail: "The readiness snapshot did not include this observation." };
  }

  if (observation.status === "available") {
    const selected = select(observation.value);
    if (selected === null || selected === undefined) {
      return { state: "unknown", text: "not reported", detail: observation.reason || "" };
    }
    return { state: okState, text: format(selected), detail: observation.reason || "" };
  }

  // Statuses that are STRUCTURAL, not failed measurements.
  //
  // `configured_not_probed` and `never_observed` are the endpoint being careful:
  // the session store is configured but this request did not perform a live
  // round trip, and worker evidence is local to whichever process answered.
  // Neither is a check that broke, and counting them as "could not run" would
  // pin the verdict at "Incomplete" forever and make it worthless. They are
  // shown with their reason and excluded from the attention count.
  if (BY_DESIGN_STATUSES.has(observation.status)) {
    return {
      state: "info",
      text: observation.status.replaceAll("_", " "),
      detail: observation.reason || "This is a limit of what the snapshot can attest, not a failure.",
    };
  }

  if (observation.status === "stale") {
    return {
      state: "degraded",
      text: "stale",
      detail: observation.reason || "This measurement is older than its freshness window.",
    };
  }

  return {
    state: "unknown",
    text: "unavailable",
    detail: observation.reason || "This measurement could not be taken. It is not a statement that the value is zero.",
  };
}

/** A yes/no schema check. A missing table is a failure, not an absent value. */
export function describeSchemaCheck(observation) {
  if (!observation || observation.status !== "available") {
    return describeObservation(observation);
  }
  return observation.value
    ? { state: "ok", text: "Present", detail: "" }
    : { state: "failed", text: "Missing", detail: "This table or column is absent. Features depending on it will fail." };
}

/** A dependency with a readiness flag and a latency. */
export function describeDependency(dependency, { name }) {
  if (!dependency) {
    return { state: "unknown", text: "not reported", detail: `The snapshot did not include ${name}.` };
  }
  const latency = dependency.latencyMs != null ? ` · ${dependency.latencyMs}ms` : "";
  if (dependency.ready) {
    return { state: "ok", text: `Reachable${latency}`, detail: dependency.backend ? `Backend: ${dependency.backend}` : "" };
  }
  if (dependency.configured === false) {
    return {
      state: "degraded",
      text: "Not configured",
      detail: `${name} is not configured; the in-process fallback is per-instance.`,
    };
  }
  return { state: "failed", text: "Unreachable", detail: dependency.error || `${name} is configured but did not answer.` };
}

/** A required environment secret, present or not. Never says what it holds. */
export function describeSecretPresence(present, { name }) {
  if (present === null || present === undefined) {
    return { state: "unknown", text: "not reported", detail: "" };
  }
  return present
    ? { state: "ok", text: "Set", detail: "" }
    : { state: "failed", text: "Not set", detail: `${name} is required for outbound mail. Sending will fail without it.` };
}

/**
 * Roll a set of checks up into ONE verdict.
 *
 * The rule is deliberately pessimistic and stated on screen: the platform is
 * only "Ready" when nothing failed, nothing is degraded, and every check
 * actually ran. A check that could not run makes the verdict "Incomplete",
 * never "Ready" — a green verdict resting on measurements that did not happen
 * is the failure mode this whole pass exists to remove.
 */
export function rollUp(groups) {
  const counts = { failed: 0, degraded: 0, unknown: 0, ok: 0, info: 0 };
  for (const group of groups) {
    for (const check of group.checks) {
      counts[check.state] = (counts[check.state] || 0) + 1;
    }
  }

  const attention = counts.failed + counts.degraded + counts.unknown;

  if (counts.failed > 0) {
    return {
      verdict: "not_ready",
      tone: "danger",
      headline: counts.failed === 1 ? "1 check failed" : `${counts.failed} checks failed`,
      detail: "A failed check means a capability is unavailable, not merely reduced.",
      counts,
      attention,
    };
  }
  if (counts.degraded > 0) {
    return {
      verdict: "degraded",
      tone: "warning",
      headline: counts.degraded === 1 ? "1 check degraded" : `${counts.degraded} checks degraded`,
      detail: "Everything is working, but at least one protection is running on a fallback that a scaled deployment would not share.",
      counts,
      attention,
    };
  }
  if (counts.unknown > 0) {
    return {
      verdict: "incomplete",
      tone: "warning",
      headline: counts.unknown === 1 ? "1 check could not run" : `${counts.unknown} checks could not run`,
      detail: "Nothing has reported a problem, but this is not a clean bill of health: a measurement that did not happen is not a passing one.",
      counts,
      attention,
    };
  }
  return {
    verdict: "ready",
    tone: "accent",
    headline: "All checks passed",
    detail: "Every check ran and every one reported a healthy answer.",
    counts,
    attention,
  };
}
