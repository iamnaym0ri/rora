// RORA — Phase 4. THE DURABLE SCHEDULER PAUSE.
//
// A platform runtime control, and §15's test applied honestly.
//
// §15: "If current control requires manual source-code change / environment
// edit / deployment, determine whether a durable runtime control is
// appropriate. Do not create mutable runtime configuration merely because Admin
// wants more buttons."
//
// The test it passes: today, stopping a misbehaving background scheduler
// requires an environment edit and a redeploy, or nothing at all — the
// moderation review and interpretation schedulers have no gate whatsoever. That
// is a real incident-response gap, not a missing button: an operator watching a
// scheduler hammer a failing dependency has no way to stop it that does not
// also restart the API.
//
// ─── WHY DURABLE AND NOT `scheduler.stop()` ─────────────────────────────────
//
// Both schedulers already expose `stop()`, and calling it would have been the
// smaller change. It would also have been a lie in two directions:
//
//   · it is PROCESS-LOCAL. Pausing in one instance says nothing about another,
//     and the platform heartbeat's own claim is `at_least_one_instance` — the
//     control plane does not know how many instances exist;
//   · it does not SURVIVE A RESTART. A scheduler paused during an incident
//     would silently re-arm on the next deploy, which is the worst possible
//     moment for it to come back.
//
// A durable flag every instance consults before its next pass has neither
// problem, and the verification can read the same row back.
//
// ─── AND WHAT A PAUSE DOES NOT DO ───────────────────────────────────────────
//
// It does not kill an in-flight pass, stop a container, or touch a process.
// A pass already running finishes. The claim the control plane may make is
// exactly `no further scheduled pass will begin`, and `PAUSE_CLAIM_TEXT` is the
// only sentence a surface may render for it.

import { getSetting, setSetting } from "./systemSettings.js";

/**
 * The closed vocabulary of pausable schedulers.
 *
 * Closed on purpose: a pause key is a promise that something reads it. An
 * operator offered `worker.variant_layer` here, where nothing consults the
 * flag, would have been given a decorative control — the exact Phase 1 defect.
 * Adding a member means adding the check in that scheduler in the same change.
 */
export const PAUSABLE_SCHEDULER = Object.freeze({
  MODERATION_REVIEW: "moderation_review",
  INTERPRETATION: "interpretation",
  AUTOMATION_CYCLE: "automation_cycle",
  OBSERVER_SWEEP: "observer_sweep",
});

export const PAUSABLE_SCHEDULER_IDS = Object.freeze(Object.values(PAUSABLE_SCHEDULER));

export const SCHEDULER_DESCRIPTOR = Object.freeze({
  [PAUSABLE_SCHEDULER.MODERATION_REVIEW]: {
    schedulerId: PAUSABLE_SCHEDULER.MODERATION_REVIEW,
    displayName: "Moderation review scheduler",
    systemId: "worker.moderation_review",
    effect: "Emission-debounced moderation passes stop being started. Verses stay bound; nothing is unbound.",
    module: "verseArch/moderationService/moderationReviewScheduler.js",
  },
  [PAUSABLE_SCHEDULER.INTERPRETATION]: {
    schedulerId: PAUSABLE_SCHEDULER.INTERPRETATION,
    displayName: "Interpretation scheduler",
    systemId: "worker.interpretation",
    effect: "The daily analytics interpretation sweep stops being started. Existing insights are untouched.",
    module: "verseArch/interpretationService/interpretationScheduler.js",
  },
  // PHASE 5. Distinct from `platform.automation.pause`, and the difference is
  // worth knowing before reaching for either: the automation POSTURE stops
  // policies acting while incidents keep being opened and monitoring windows
  // keep being swept; pausing the SCHEDULER stops the pass entirely, so nothing
  // is noticed either. The posture is the safety control. This is the "stop
  // doing work" control, for when the cycle itself is the problem.
  [PAUSABLE_SCHEDULER.AUTOMATION_CYCLE]: {
    schedulerId: PAUSABLE_SCHEDULER.AUTOMATION_CYCLE,
    displayName: "Automation cycle",
    systemId: "admin.control_plane",
    effect:
      "Incident promotion, monitoring sweeps and policy evaluation stop being started. No policy is disarmed and no incident is "
      + "changed; the pass simply does not run.",
    module: "automationArch/automationScheduler.js",
  },
  // CLOSURE PHASE. Pausing this stops the platform LOOKING, which is a heavier
  // decision than it sounds: the automation cycle's stale-evidence gate will
  // then refuse every policy within fifteen minutes, and Admin health goes
  // stale rather than wrong. Offered because a collector storm is a real
  // failure mode, not because it is a routine control.
  [PAUSABLE_SCHEDULER.OBSERVER_SWEEP]: {
    schedulerId: PAUSABLE_SCHEDULER.OBSERVER_SWEEP,
    displayName: "Resident observer sweep",
    systemId: "admin.control_plane",
    effect:
      "No further observation sweep will begin. Existing observations are untouched and go stale on their own freshness windows; "
      + "automation stops acting shortly afterwards because its evidence ages out.",
    module: "observerArch/observerScheduler.js",
  },
});

export const PAUSE_CLAIM_TEXT =
  "No further scheduled pass will begin while this is paused. A pass already running is not interrupted, and no process is stopped.";

const KEY_PREFIX = "scheduler_pause.";

export function pauseSettingKey(schedulerId) {
  if (!PAUSABLE_SCHEDULER_IDS.includes(schedulerId)) {
    throw Object.assign(new Error(`Unknown scheduler: ${schedulerId}`), {
      status: 400, code: "scheduler_unknown", preEffect: true,
    });
  }
  return `${KEY_PREFIX}${schedulerId}`;
}

/**
 * Is this scheduler paused right now?
 *
 * FAILS OPEN, deliberately, and this is the one place in the control plane
 * where that is the safe direction. The consumer is a scheduler deciding
 * whether to do its normal work; if the settings read fails, the choice is
 * between "keep moderating content" and "stop moderating content because a
 * config read timed out". `getSetting` already never throws and returns the
 * default, so an unreachable database leaves the platform doing its job.
 *
 * The pause is an OPERATOR OVERRIDE of normal behaviour, not a safety
 * interlock. A safety interlock would fail closed; this is not one, and
 * pretending otherwise would make a database blip into a moderation outage.
 */
export async function isSchedulerPaused(schedulerId) {
  const value = await getSetting(pauseSettingKey(schedulerId), null);
  return value?.paused === true;
}

/** The full durable record, for the operator surface and for verification. */
export async function readSchedulerPause(schedulerId) {
  const descriptor = SCHEDULER_DESCRIPTOR[schedulerId];
  const value = await getSetting(pauseSettingKey(schedulerId), null);
  return {
    ...descriptor,
    paused: value?.paused === true,
    reason: value?.reason || null,
    pausedAt: value?.pausedAt || null,
    changedBy: value?.changedBy || null,
    claim: PAUSE_CLAIM_TEXT,
  };
}

export async function readAllSchedulerPauses() {
  return Promise.all(PAUSABLE_SCHEDULER_IDS.map((id) => readSchedulerPause(id)));
}

/**
 * Set the durable pause flag.
 *
 * Writes a whole value rather than a boolean so the row carries WHY and WHO —
 * an operator finding a paused scheduler at 3am needs the reason more than the
 * flag.
 */
export async function setSchedulerPause(schedulerId, { paused, reason = null, changedBy = null }) {
  const key = pauseSettingKey(schedulerId);
  const value = paused
    ? {
      paused: true,
      reason: String(reason || "").slice(0, 500) || null,
      pausedAt: new Date().toISOString(),
      changedBy: changedBy || null,
    }
    : { paused: false, reason: null, pausedAt: null, changedBy: changedBy || null };
  await setSetting(key, value, { updatedBy: null });
  return value;
}
