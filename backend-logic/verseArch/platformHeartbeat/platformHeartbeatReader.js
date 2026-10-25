// COMMAND PANEL V2 — Phase 7.1 §5. One heartbeat read, four coverage answers.
//
// The health projection needs coverage for FOUR different intervals, and they
// are not interchangeable:
//
//   selected     the window the owner picked (24h / 7d / 30d / all). Qualifies
//                the two counters.
//   retained     up to 400 days. Qualifies the two retained measures.
//   currentHour  §6 requires COMPLETE current-hour coverage before the read
//                degradation rule may speak. A different window from the
//                selected one, so it gets its own attestation rather than
//                borrowing.
//   coveredDays  which whole UTC days the heartbeat can attest, so a rate
//                baseline can exclude the days nobody was watching.
//
// All four come from ONE read. Four reads would be four chances for the answers
// to disagree with each other about the same minute.
//
// ── THE BOUND, AND WHY IT IS A REFUSAL RATHER THAN A SAMPLE ────────────────
//
// 400 days at a 300s cadence is 115,200 slots per writer, well past
// MAX_COVERAGE_ROWS. Evaluating coverage from a truncated slot list would
// under-count covered slots and manufacture an outage out of a row limit — on
// the one surface whose entire job is to say whether an absence is real. So a
// window wider than one bounded read answers
// `unavailable / coverage_window_exceeds_read_limit`, by name, and the
// measurements it qualifies stay honest about not knowing.

import { platformHeartbeatModel as defaultModel, MAX_COVERAGE_ROWS } from "./platformHeartbeatModel.js";
import { evaluateHeartbeatCoverage } from "./platformHeartbeatCoverage.js";
import {
  COVERAGE_ATTESTATION,
  COVERAGE_REASON,
  HEARTBEAT_CADENCE_SECONDS,
  HEARTBEAT_CLAIM,
  slotFor,
} from "./platformHeartbeatContract.js";
import { unavailableValue } from "../../roraArch/contracts/valueState.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** Days of history a rate baseline needs, plus one so the excluded current day is still fetched. */
export const BASELINE_LOOKBACK_DAYS = 36;

function refused(reason, window, cadenceSeconds) {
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
  });
}

function msOf(value) {
  if (value == null || value === "") return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Read the heartbeat once and evaluate every coverage answer the health
 * projection needs.
 *
 * Never throws. A failure returns four `unattested` answers and an empty
 * covered-day set, which withdraws every coverage-dependent rule — §4.5's rule,
 * applied at the boundary rather than trusted to each caller.
 */
export async function readHealthCoverage({
  selectedWindow,
  retainedWindow,
  now = new Date(),
  model = defaultModel,
  cadenceSeconds = HEARTBEAT_CADENCE_SECONDS,
  maxRows = MAX_COVERAGE_ROWS,
} = {}) {
  const at = now instanceof Date ? now : new Date(now);
  const nowMs = at.getTime();
  const spanLimitMs = maxRows * cadenceSeconds * 1000;

  const selected = selectedWindow || { key: "selected", from: null, to: at.toISOString() };
  const retained = retainedWindow || { key: "retained_history", from: null, to: at.toISOString() };
  const currentHourWindow = Object.freeze({
    key: "current_hour",
    from: new Date(Math.floor(nowMs / HOUR_MS) * HOUR_MS).toISOString(),
    to: at.toISOString(),
  });

  const baselineFromMs = nowMs - BASELINE_LOOKBACK_DAYS * DAY_MS;
  const selectedFromMs = msOf(selected.from);
  // The read must cover the baseline AND the selected window, when the selected
  // window is inside the bound. `all` with no rows has no `from` at all, which
  // is the launch case and reads as just the baseline range.
  const wantedFromMs = Math.min(
    baselineFromMs,
    selectedFromMs != null && nowMs - selectedFromMs <= spanLimitMs ? selectedFromMs : baselineFromMs,
  );
  const readFromMs = Math.max(wantedFromMs, nowMs - spanLimitMs);

  let read;
  try {
    read = await model.readCoverageWindow({
      from: new Date(readFromMs).toISOString(),
      to: at.toISOString(),
    });
  } catch {
    read = { ok: false, code: "HEARTBEAT_READ_THREW" };
  }

  const unattestedAll = (reason) => Object.freeze({
    selected: refused(reason, selected, cadenceSeconds),
    retained: refused(reason, retained, cadenceSeconds),
    currentHour: refused(reason, currentHourWindow, cadenceSeconds),
    coveredDays: new Set(),
    readOk: false,
  });

  if (!read?.ok) return unattestedAll(COVERAGE_REASON.READ_FAILED);

  // How far back this particular read can speak for. Normally the range asked
  // for; when the row cap was hit, the oldest row actually returned. Windows are
  // measured against THIS rather than against what was requested, so a capped
  // read refuses the part it cannot see instead of under-counting it.
  const horizonMs = Math.max(readFromMs, msOf(read.readCoversFrom) ?? readFromMs);

  const evaluateFor = (window) => {
    const fromMs = msOf(window.from);
    // No lower bound (`all` against an empty store) is not "the whole of time";
    // it is a window whose start this reader cannot pin, so it is refused rather
    // than silently treated as the read's own start.
    if (fromMs == null) {
      return refused(
        read.earliestRetainedAt ? COVERAGE_REASON.WINDOW_UNRESOLVED : COVERAGE_REASON.NEVER_REPORTED,
        window, cadenceSeconds,
      );
    }
    if (fromMs < horizonMs) return refused(COVERAGE_REASON.WINDOW_EXCEEDS_READ_LIMIT, window, cadenceSeconds);
    return evaluateHeartbeatCoverage({
      slots: read.slots,
      writersInWindow: read.writersInWindow,
      earliestRetainedAt: read.earliestRetainedAt,
      window,
      cadenceSeconds,
    });
  };

  // ── Which whole UTC days the heartbeat can attest ────────────────────────
  // A day counts only when EVERY slot in it was recorded. A day with one gap is
  // not a slightly-worse day for a baseline; it is a day whose zero might be an
  // absence, and averaging it in is how a real incident later looks normal.
  const slotsPerDay = Math.floor(DAY_MS / (cadenceSeconds * 1000));
  const perDay = new Map();
  for (const value of read.slots) {
    const slot = slotFor(value, cadenceSeconds);
    if (!slot) continue;
    const day = slot.toISOString().slice(0, 10);
    if (!perDay.has(day)) perDay.set(day, new Set());
    perDay.get(day).add(slot.getTime());
  }
  const coveredDays = new Set();
  for (const [day, slots] of perDay) {
    // A day only counts when the read could SEE all of it. A day clipped by the
    // horizon looks short on slots, and admitting it would put a partially-read
    // day into a rate baseline as though it had gaps.
    if (Date.parse(`${day}T00:00:00.000Z`) < horizonMs) continue;
    if (slots.size >= slotsPerDay) coveredDays.add(day);
  }

  // VERSE-B6S2 (iMac SR-C00-03): the newest tick this read saw, whatever the
  // selected window. A 25-hour outage leaves the 24-hour window empty, but the
  // last check-in is still known, and "never checked" would be false.
  const latestMs = (Array.isArray(read.slots) ? read.slots : [])
    .map((value) => msOf(value)).filter((ms) => ms != null).reduce((max, ms) => Math.max(max, ms), -Infinity);

  return Object.freeze({
    selected: evaluateFor(selected),
    retained: evaluateFor(retained),
    currentHour: evaluateFor(currentHourWindow),
    coveredDays,
    readOk: true,
    latestTickAt: Number.isFinite(latestMs) ? new Date(latestMs).toISOString() : null,
    earliestRetainedAt: read.earliestRetainedAt,
    horizonAt: new Date(horizonMs).toISOString(),
    truncated: read.truncated === true,
  });
}
