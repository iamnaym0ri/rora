// COMMAND PANEL V2 — Phase 7.1 §4/§5. What a reader does with the heartbeat,
// INCLUDING what its absence means.
//
// Pure. Takes measured slots and a window, returns a three-state coverage
// envelope. No database, no clock of its own.
//
// ─── THE RULE THIS FILE EXISTS TO ENFORCE ───────────────────────────────────
//
// §4.5, quoting Phase 7: "A monitoring signal that fails silently is worse than
// none." If the heartbeat is missing, or its read fails, or the window reaches
// back before the heartbeat existed, coverage is `unavailable` with a reason —
// and every rule that requires coverage is withdrawn. It must NEVER become a
// healthy zero, and it must never become a reassuring percentage.
//
// The subtlest case is the last one, and it is the LAUNCH case. The store is
// empty today. Tomorrow it holds one day of ticks. An owner selecting "30 days"
// would then see 288 of 8,640 slots covered — 3% — which reads as a
// catastrophic outage and is in fact a heartbeat that is one day old. There is
// no honest number for the 29 days before the heartbeat existed, so there is no
// number: the answer is `unavailable / platform_heartbeat_started_after_window`.

import { okValue, unavailableValue } from "../../roraArch/contracts/valueState.js";
import {
  COVERAGE_ATTESTATION,
  COVERAGE_REASON,
  HEARTBEAT_CADENCE_SECONDS,
  HEARTBEAT_CLAIM,
  expectedSlots,
  firstSlotInWindow,
  slotFor,
} from "./platformHeartbeatContract.js";

/**
 * Instant → epoch ms, or null.
 *
 * THE EXPLICIT NULLISH GUARD IS load-bearing, and the live smoke is what found
 * that out. `new Date(null)` is NOT `Invalid Date` — it is the epoch, `0`, a
 * perfectly finite number. So an absent `earliestRetainedAt` sailed through the
 * "has the heartbeat ever reported?" guard, the evaluator went on to compute
 * coverage against a window it could not attest, and an EMPTY STORE rendered
 * `{ state: "ok", value: 0 }`.
 *
 * That is the healthy zero §4.5 exists to forbid, produced by a one-character
 * type coercion, in the one file whose entire job is to refuse it. `0`, `false`
 * and `""` all coerce to a valid Date or a NaN in ways worth refusing by name
 * rather than by arithmetic.
 */
function asMs(value) {
  if (value == null || value === "") return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function unattested(reason, { window, cadenceSeconds, extra = {} }) {
  return Object.freeze({
    claim: HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE,
    attestation: COVERAGE_ATTESTATION.UNATTESTED,
    cadenceSeconds,
    envelope: unavailableValue(reason),
    expected: unavailableValue(reason),
    missed: unavailableValue(reason),
    longestGapSeconds: unavailableValue(reason),
    writersObserved: unavailableValue(reason),
    firstTickAt: null,
    lastTickAt: null,
    window: Object.freeze({ ...window }),
    ...extra,
  });
}

/**
 * Evaluate coverage for one window.
 *
 * @param {object}   input
 * @param {string[]} input.slots              distinct `tick_at` values observed INSIDE the window
 * @param {number}   input.writersInWindow    distinct writer identities observed inside the window
 * @param {string}   input.earliestRetainedAt the earliest tick the store still holds, ANYWHERE
 * @param {object}   input.window             `{ key, from, to }`
 * @param {string}   input.readReason         set when the read itself failed
 */
export function evaluateHeartbeatCoverage({
  slots = [],
  writersInWindow = 0,
  earliestRetainedAt = null,
  window = {},
  cadenceSeconds = HEARTBEAT_CADENCE_SECONDS,
  readReason = null,
} = {}) {
  const bounds = Object.freeze({ key: window.key || "selected", from: window.from || null, to: window.to || null });

  // 1. The read failed. Nothing below is knowable.
  if (readReason) return unattested(COVERAGE_REASON.READ_FAILED, { window: bounds, cadenceSeconds, extra: { readReason } });

  const fromMs = asMs(bounds.from);
  const toMs = asMs(bounds.to);
  if (fromMs == null || toMs == null) {
    return unattested(COVERAGE_REASON.WINDOW_UNRESOLVED, { window: bounds, cadenceSeconds });
  }

  // 2. The store has never held a tick. The launch state — NOT a zero, and not
  //    an outage either: nothing has ever been asked to write.
  const earliestMs = asMs(earliestRetainedAt);
  if (earliestMs == null) {
    return unattested(COVERAGE_REASON.NEVER_REPORTED, { window: bounds, cadenceSeconds });
  }

  // 3. The window reaches back before the heartbeat's own first tick. See the
  //    header: the earlier part is unattestable, and a percentage would render
  //    the heartbeat's youth as an outage. One slot of tolerance, because the
  //    first tick lands inside the first slot rather than on its boundary.
  const earliestSlotMs = slotFor(earliestMs, cadenceSeconds)?.getTime() ?? earliestMs;
  if (fromMs < earliestSlotMs) {
    return unattested(COVERAGE_REASON.STARTED_AFTER_WINDOW, {
      window: bounds,
      cadenceSeconds,
      extra: { heartbeatStartedAt: new Date(earliestSlotMs).toISOString() },
    });
  }

  const expected = expectedSlots({ from: fromMs, to: toMs, cadenceSeconds });
  if (expected == null) {
    return unattested(COVERAGE_REASON.WINDOW_UNRESOLVED, { window: bounds, cadenceSeconds });
  }
  if (expected === 0) {
    return unattested(COVERAGE_REASON.WINDOW_SHORTER_THAN_CADENCE, {
      window: bounds,
      cadenceSeconds,
    });
  }

  // 4. Count COVERED SLOTS, not rows. Two live instances at one slot are one
  //    covered slot and two writers, and the claim is about the former.
  const cadenceMs = cadenceSeconds * 1000;
  // The SAME lower bound `expectedSlots` counted from. Flooring here while it
  // rounds up would put the observed and expected sets one slot out of step, so
  // a fully covered window would report one missed slot forever.
  const windowStartSlot = firstSlotInWindow(fromMs, cadenceSeconds).getTime();
  const observedSlots = new Set();
  for (const value of slots) {
    const ms = asMs(value);
    if (ms == null) continue;
    const slotMs = slotFor(ms, cadenceSeconds)?.getTime();
    // Strictly inside the expected range: at or after the window's first slot,
    // and before the in-flight slot `expectedSlots` already excluded.
    if (slotMs == null || slotMs < windowStartSlot) continue;
    if (slotMs >= windowStartSlot + expected * cadenceMs) continue;
    observedSlots.add(slotMs);
  }

  const observed = observedSlots.size;
  const missed = expected - observed;

  // 5. The longest unbroken run of missed slots. More actionable than the
  //    total: 12 scattered misses and one hour-long hole are different events,
  //    and a single "missed" number cannot tell an owner which they had.
  let longestGapSlots = 0;
  let run = 0;
  for (let index = 0; index < expected; index += 1) {
    if (observedSlots.has(windowStartSlot + index * cadenceMs)) {
      run = 0;
    } else {
      run += 1;
      if (run > longestGapSlots) longestGapSlots = run;
    }
  }

  const sortedObserved = [...observedSlots].sort((left, right) => left - right);
  return Object.freeze({
    claim: HEARTBEAT_CLAIM.AT_LEAST_ONE_INSTANCE,
    attestation: missed === 0 ? COVERAGE_ATTESTATION.COMPLETE : COVERAGE_ATTESTATION.INCOMPLETE,
    cadenceSeconds,
    envelope: okValue(observed),
    expected: okValue(expected),
    missed: okValue(missed),
    longestGapSeconds: okValue(longestGapSlots * cadenceSeconds),
    // Observable BESIDE the claim, never promoted into it. A reader may show
    // "3 instances were writing"; nothing may conclude from it that 3 instances
    // were expected.
    writersObserved: okValue(Number(writersInWindow) || 0),
    firstTickAt: sortedObserved.length ? new Date(sortedObserved[0]).toISOString() : null,
    lastTickAt: sortedObserved.length ? new Date(sortedObserved[sortedObserved.length - 1]).toISOString() : null,
    window: bounds,
  });
}

/** True only when the window is fully attested. The gate every coverage-dependent rule reads. */
export function isAttestedComplete(coverage) {
  return coverage?.attestation === COVERAGE_ATTESTATION.COMPLETE;
}
