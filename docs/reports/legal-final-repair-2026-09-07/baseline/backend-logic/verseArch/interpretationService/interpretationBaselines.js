// COMMAND PANEL V2 — Phase 5d. Baselines, deviation, and the judgement of what
// is worth saying.
//
// THIS MODULE IS PURE. No database, no clock, no hidden state: everything it
// concludes is a function of the series rows it is handed and the constants
// named at the top, so a later reader can re-derive any statement from the
// stored rows alone. Not modelling — baselines and deviation against a Verse's
// OWN past.
//
// ─── THE WINDOW ─────────────────────────────────────────────────────────────
//
// The unit is the UTC day. The CURRENT window is the seven most recent COMPLETE
// days; the BASELINE is the four seven-day windows before it. Because every
// window holds all seven weekdays, phase alignment is by construction — "this
// Tuesday-to-Monday against the previous four Tuesday-to-Mondays" — without
// needing four same-weekday samples per weekday.
//
// ─── KNOWING WHEN THERE IS NO BASELINE ──────────────────────────────────────
//
// The hard part is not the arithmetic. A window is USABLE only if every one of
// its days is COVERED (attested by the service's own coverage series), no hour
// in it is `unavailable`, and it carries at most one recipe generation, the
// same as the current window's. Fewer than four usable baseline windows is a
// first-class outcome — `insufficient_history` if the history simply has not
// started yet, `history_gap` if it had started and has a hole — and it produces
// NO statement. A missing hour on a COVERED day is zero; a day that is not
// covered is not zero, it is unknown.
//
// ─── WHAT IS WORTH SAYING ───────────────────────────────────────────────────
//
// A deviation must be large relative to the baseline (half, or double) AND
// outside the baseline's whole range AND large in absolute terms AND rest on a
// baseline with enough in it to compare against. Every threshold is a named
// constant below, and every statement carries the numbers it rests on. The
// correct answer when nothing clears the bar is nothing.

import {
  CONFIDENCE_TOKEN,
  MIXED_GENERATION_TOKEN,
  NOT_STANDING_REASON,
  STATEMENT_EVIDENCE,
  STATEMENT_RESULT,
  STATEMENT_TOKEN,
  STATUS_TOKEN,
} from "./interpretationServiceDeclaration.js";
import { DAY_MS, HOUR_MS, addMs, utcDayStart } from "./interpretationFold.js";

// ─── Constants ──────────────────────────────────────────────────────────────

export const WINDOW_DAYS = 7;
export const BASELINE_WINDOWS = 4;
export const LOOKBACK_DAYS = 91;
/** A baseline whose median is below this has too little in it to compare against. */
export const MIN_BASELINE_MEDIAN = 20;
/** A deviation smaller than this many events is not worth a sentence, whatever the ratio. */
export const MIN_ABSOLUTE_DELTA = 10;
export const QUIETER_RATIO = 0.5;
export const MUCH_QUIETER_RATIO = 0.25;
export const BUSIER_RATIO = 2;
export const MUCH_BUSIER_RATIO = 4;
/** Silence is only news after weeks that regularly had at least this much. */
export const MIN_SILENCE_BASELINE_MEDIAN = 10;
export const TREND_WINDOWS = 4;
export const TREND_MIN_LARGER_END = 20;
export const TREND_RATIO = 0.5;
export const PROFILE_MIN_EVENTS = 200;
export const PROFILE_WINDOW_HOURS = 4;
export const PROFILE_MIN_SHARE = 0.5;

const WINDOWS_IN_LOOKBACK = Math.floor(LOOKBACK_DAYS / WINDOW_DAYS);

// ─── Time helpers ───────────────────────────────────────────────────────────

/**
 * The last COMPLETE UTC day a pull could have served, derived from the pull's
 * own horizon and the class's declared settle — never from the wall clock alone.
 * Buckets with `bucket_start < servedThrough − settleMs` are served; day D is
 * complete once its last hour bucket (D + 23h) is.
 */
export function lastCompleteDay({ servedThrough, settleMs }) {
  const horizon = Date.parse(servedThrough);
  if (!Number.isFinite(horizon)) return null;
  const closed = horizon - Math.max(0, Number(settleMs) || 0);
  return utcDayStart(closed - 23 * HOUR_MS - 1);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// ─── Day and window shapes ──────────────────────────────────────────────────

function dayShape(day, { hourly, coverage, generation }) {
  let events = 0;
  let writes = 0;
  let unavailable = false;
  let lastActiveHour = null;
  for (let h = 0; h < 24; h += 1) {
    const hour = addMs(day, h * HOUR_MS);
    const activity = hourly.activity.get(hour);
    if (activity) {
      if (activity.state === "ok") {
        events += Number(activity.value) || 0;
        if ((Number(activity.value) || 0) > 0) lastActiveHour = hour;
      } else unavailable = true;
    }
    const write = hourly.writes.get(hour);
    if (write) {
      if (write.state === "ok") writes += Number(write.value) || 0;
      else unavailable = true;
    }
  }
  return {
    day,
    covered: coverage.has(day),
    generation: generation.get(day) || null,
    events,
    writes,
    unavailable,
    lastActiveHour,
  };
}

function windowShape(days) {
  const generations = new Set(days.map((d) => d.generation).filter(Boolean));
  return {
    days,
    from: days[0].day,
    to: addMs(days.at(-1).day, DAY_MS),
    covered: days.every((d) => d.covered),
    unavailable: days.some((d) => d.unavailable),
    generations,
    events: days.reduce((sum, d) => sum + d.events, 0),
    writes: days.reduce((sum, d) => sum + d.writes, 0),
  };
}

function windowGeneration(window) {
  return window.generations.size === 1 ? [...window.generations][0] : null;
}

/** Why a window cannot be used, or null if it can. */
function windowProblem(window, referenceGeneration, firstCoveredDay) {
  if (!window.covered) {
    // Uncovered days BEFORE history began are not a gap, they are "not yet";
    // uncovered days after it began are a hole.
    const afterStart = firstCoveredDay != null
      && window.days.some((d) => !d.covered && d.day > firstCoveredDay);
    return afterStart ? NOT_STANDING_REASON.HISTORY_GAP : NOT_STANDING_REASON.INSUFFICIENT_HISTORY;
  }
  if (window.unavailable) return NOT_STANDING_REASON.SOURCE_UNAVAILABLE;
  if (window.generations.has(MIXED_GENERATION_TOKEN) || window.generations.size > 1) {
    return NOT_STANDING_REASON.GENERATION_CHANGED;
  }
  const own = windowGeneration(window);
  if (referenceGeneration && own && own !== referenceGeneration) return NOT_STANDING_REASON.GENERATION_CHANGED;
  return null;
}

/** The first problem among several windows, in the order they matter. */
function firstProblem(windows, referenceGeneration, firstCoveredDay) {
  const problems = windows.map((w) => windowProblem(w, referenceGeneration, firstCoveredDay)).filter(Boolean);
  if (problems.length === 0) return null;
  for (const preferred of [
    NOT_STANDING_REASON.GENERATION_CHANGED,
    NOT_STANDING_REASON.SOURCE_UNAVAILABLE,
    NOT_STANDING_REASON.HISTORY_GAP,
    NOT_STANDING_REASON.INSUFFICIENT_HISTORY,
  ]) {
    if (problems.includes(preferred)) return preferred;
  }
  return problems[0];
}

// ─── The statements ─────────────────────────────────────────────────────────

function activityLevel({ current, baseline, referenceGeneration, firstCoveredDay }) {
  const E = STATEMENT_EVIDENCE[STATEMENT_RESULT.ACTIVITY_LEVEL];
  const problem = firstProblem(baseline, referenceGeneration, firstCoveredDay);
  if (problem) return { standing: false, reason: problem };
  const values = baseline.map((w) => w.events);
  const med = median(values);
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (med < MIN_BASELINE_MEDIAN) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_TO_COMPARE };

  const value = current.events;
  const delta = Math.abs(value - med);
  let token = null;
  if (value < low && delta >= MIN_ABSOLUTE_DELTA) {
    if (value <= med * MUCH_QUIETER_RATIO) token = STATEMENT_TOKEN.MUCH_QUIETER;
    else if (value <= med * QUIETER_RATIO) token = STATEMENT_TOKEN.QUIETER;
  } else if (value > high && delta >= MIN_ABSOLUTE_DELTA) {
    if (value >= med * MUCH_BUSIER_RATIO) token = STATEMENT_TOKEN.MUCH_BUSIER;
    else if (value >= med * BUSIER_RATIO) token = STATEMENT_TOKEN.BUSIER;
  }
  if (!token) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_UNUSUAL };

  const spread = high - low;
  const confidence = delta >= Math.max(2 * spread, 2 * MIN_ABSOLUTE_DELTA)
    ? CONFIDENCE_TOKEN.HIGH
    : CONFIDENCE_TOKEN.MODERATE;
  const baselineFrom = baseline.at(-1).from;
  const baselineTo = baseline[0].to;
  return {
    standing: true,
    token,
    coversFrom: current.from,
    coversTo: current.to,
    evidence: [
      { resultKey: E.CURRENT, value, coversFrom: current.from, coversTo: current.to },
      { resultKey: E.BASELINE, value: Math.round(med), coversFrom: baselineFrom, coversTo: baselineTo },
      { resultKey: E.BASELINE_LOW, value: low, coversFrom: baselineFrom, coversTo: baselineTo },
      { resultKey: E.BASELINE_HIGH, value: high, coversFrom: baselineFrom, coversTo: baselineTo },
      { resultKey: E.BASELINE_WEEKS, value: baseline.length, coversFrom: baselineFrom, coversTo: baselineTo },
      { resultKey: E.CONFIDENCE, value: confidence, coversFrom: current.from, coversTo: current.to },
    ],
  };
}

function activitySilence({ windows, referenceGeneration, firstCoveredDay }) {
  const E = STATEMENT_EVIDENCE[STATEMENT_RESULT.ACTIVITY_SILENCE];
  // Z = the run of silent, usable windows starting at the current one.
  let silent = 0;
  while (silent < windows.length) {
    const w = windows[silent];
    if (windowProblem(w, referenceGeneration, firstCoveredDay) || w.events !== 0) break;
    silent += 1;
  }
  if (silent === 0) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_UNUSUAL };
  if (silent + BASELINE_WINDOWS > windows.length) {
    // The silence began before the lookback can see a baseline for it.
    return { standing: false, reason: NOT_STANDING_REASON.NOTHING_TO_COMPARE };
  }
  const baseline = windows.slice(silent, silent + BASELINE_WINDOWS);
  const problem = firstProblem(baseline, referenceGeneration, firstCoveredDay);
  if (problem) return { standing: false, reason: problem };
  const med = median(baseline.map((w) => w.events));
  if (med < MIN_SILENCE_BASELINE_MEDIAN) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_TO_COMPARE };

  const lastActive = baseline
    .flatMap((w) => w.days)
    .map((d) => d.lastActiveHour)
    .filter(Boolean)
    .sort()
    .at(-1);
  const since = lastActive ? Date.parse(lastActive) + HOUR_MS : Date.parse(baseline[0].to);
  const silentFrom = windows[silent - 1].from;
  const silentTo = windows[0].to;
  return {
    standing: true,
    token: STATEMENT_TOKEN.WENT_SILENT,
    coversFrom: silentFrom,
    coversTo: silentTo,
    evidence: [
      { resultKey: E.SINCE, value: since, coversFrom: baseline.at(-1).from, coversTo: baseline[0].to },
      { resultKey: E.WEEKS, value: silent, coversFrom: silentFrom, coversTo: silentTo },
      { resultKey: E.BASELINE, value: Math.round(med), coversFrom: baseline.at(-1).from, coversTo: baseline[0].to },
      {
        resultKey: E.CONFIDENCE,
        value: silent >= 2 ? CONFIDENCE_TOKEN.HIGH : CONFIDENCE_TOKEN.MODERATE,
        coversFrom: silentFrom,
        coversTo: silentTo,
      },
    ],
  };
}

function writesTrend({ windows, referenceGeneration, firstCoveredDay }) {
  const E = STATEMENT_EVIDENCE[STATEMENT_RESULT.WRITES_TREND];
  const recent = windows.slice(0, TREND_WINDOWS);
  if (recent.length < TREND_WINDOWS) return { standing: false, reason: NOT_STANDING_REASON.INSUFFICIENT_HISTORY };
  const problem = firstProblem(recent, referenceGeneration, firstCoveredDay);
  if (problem) return { standing: false, reason: problem };
  // Oldest first.
  const values = recent.map((w) => w.writes).reverse();
  const first = values[0];
  const last = values.at(-1);
  const decreasing = values.every((v, i) => i === 0 || v < values[i - 1]);
  const increasing = values.every((v, i) => i === 0 || v > values[i - 1]);
  let token = null;
  if (decreasing && first >= TREND_MIN_LARGER_END && last <= first * TREND_RATIO) token = STATEMENT_TOKEN.SLOWING;
  else if (increasing && last >= TREND_MIN_LARGER_END && last >= first / TREND_RATIO) token = STATEMENT_TOKEN.ACCELERATING;
  if (!token) {
    return {
      standing: false,
      reason: Math.max(first, last) < TREND_MIN_LARGER_END
        ? NOT_STANDING_REASON.NOTHING_TO_COMPARE
        : NOT_STANDING_REASON.NOTHING_UNUSUAL,
    };
  }
  const from = recent.at(-1).from;
  const to = recent[0].to;
  const strong = token === STATEMENT_TOKEN.SLOWING ? last <= first * 0.25 : last >= first * 4;
  return {
    standing: true,
    token,
    coversFrom: from,
    coversTo: to,
    evidence: [
      { resultKey: E.FIRST, value: first, coversFrom: recent.at(-1).from, coversTo: recent.at(-1).to },
      { resultKey: E.LAST, value: last, coversFrom: recent[0].from, coversTo: recent[0].to },
      { resultKey: E.WEEKS, value: recent.length, coversFrom: from, coversTo: to },
      { resultKey: E.CONFIDENCE, value: strong ? CONFIDENCE_TOKEN.HIGH : CONFIDENCE_TOKEN.MODERATE, coversFrom: from, coversTo: to },
    ],
  };
}

/** A description of a stable shape, not a deviation: over covered days, where in the day activity falls. */
function activityHours({ days, hourly, computedThrough }) {
  const E = STATEMENT_EVIDENCE[STATEMENT_RESULT.ACTIVITY_HOURS];
  const histogram = new Array(24).fill(0);
  let total = 0;
  let from = null;
  for (const day of days) {
    if (!day.covered || day.unavailable) continue;
    for (let h = 0; h < 24; h += 1) {
      const envelope = hourly.activity.get(addMs(day.day, h * HOUR_MS));
      const value = envelope?.state === "ok" ? Number(envelope.value) || 0 : 0;
      histogram[h] += value;
      total += value;
    }
    if (!from) from = day.day;
  }
  if (total < PROFILE_MIN_EVENTS) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_TO_COMPARE };
  let bestStart = 0;
  let bestSum = -1;
  for (let start = 0; start < 24; start += 1) {
    let sum = 0;
    for (let k = 0; k < PROFILE_WINDOW_HOURS; k += 1) sum += histogram[(start + k) % 24];
    if (sum > bestSum) { bestSum = sum; bestStart = start; }
  }
  const share = bestSum / total;
  if (share < PROFILE_MIN_SHARE) return { standing: false, reason: NOT_STANDING_REASON.NOTHING_UNUSUAL };
  const to = addMs(computedThrough, DAY_MS);
  // The most recent occurrence of the window's start, as a timestamp a surface
  // renders in the reader's local time. An hour-of-day is not a timestamp;
  // this is the honest way to say "8pm" without the service knowing a timezone.
  const windowStart = Date.parse(computedThrough) + bestStart * HOUR_MS;
  return {
    standing: true,
    token: STATEMENT_TOKEN.CONCENTRATED,
    coversFrom: from,
    coversTo: to,
    evidence: [
      { resultKey: E.WINDOW_START, value: windowStart, coversFrom: from, coversTo: to },
      { resultKey: E.WINDOW_HOURS, value: PROFILE_WINDOW_HOURS, coversFrom: from, coversTo: to },
      { resultKey: E.SHARE_PERCENT, value: Math.round(share * 100), coversFrom: from, coversTo: to },
      { resultKey: E.EVENTS, value: total, coversFrom: from, coversTo: to },
    ],
  };
}

// ─── The interpretation ─────────────────────────────────────────────────────

/**
 * Interpret one Verse's series as of `computedThrough` (the last complete day).
 *
 * `hourly.activity` / `hourly.writes`: Map<hourStartIso, envelope>;
 * `coverage`: Set<dayStartIso>; `generation`: Map<dayStartIso, token>.
 *
 * Returns the status token, the standing statements with their evidence, and —
 * for every statement kind that does not stand — the reason it does not.
 */
export function interpret({ hourly, coverage, generation, computedThrough }) {
  const through = utcDayStart(computedThrough);
  const days = [];
  for (let i = LOOKBACK_DAYS - 1; i >= 0; i -= 1) {
    days.push(dayShape(addMs(through, -i * DAY_MS), { hourly, coverage, generation }));
  }
  const coveredDays = days.filter((d) => d.covered);
  const firstCoveredDay = coveredDays[0]?.day ?? null;

  // Windows, newest first: windows[0] is the current one.
  const windows = [];
  for (let k = 0; k < WINDOWS_IN_LOOKBACK; k += 1) {
    const end = days.length - k * WINDOW_DAYS;
    windows.push(windowShape(days.slice(end - WINDOW_DAYS, end)));
  }
  const current = windows[0];
  const baseline = windows.slice(1, 1 + BASELINE_WINDOWS);
  const referenceGeneration = windowGeneration(current);

  const notStanding = {};
  const statements = [];
  const context = {
    historyDays: coveredDays.length,
    firstCoveredDay,
    currentWindow: { from: current.from, to: current.to, events: current.events, writes: current.writes },
    baselineWindows: baseline.map((w) => ({ from: w.from, to: w.to, events: w.events, writes: w.writes })),
  };

  const record = (resultKey, outcome) => {
    if (outcome.standing) statements.push({ resultKey, ...outcome });
    else notStanding[resultKey] = outcome.reason;
  };

  if (coveredDays.length === 0) {
    for (const key of Object.values(STATEMENT_RESULT)) notStanding[key] = NOT_STANDING_REASON.INSUFFICIENT_HISTORY;
    return { status: STATUS_TOKEN.INSUFFICIENT_HISTORY, statements, notStanding, context };
  }

  // The current window gates every comparison. A hole in it, an unavailable
  // hour in it, or two generations in it, and nothing can be compared to it.
  const currentProblem = windowProblem(current, null, firstCoveredDay);
  if (currentProblem) {
    for (const key of [STATEMENT_RESULT.ACTIVITY_LEVEL, STATEMENT_RESULT.ACTIVITY_SILENCE, STATEMENT_RESULT.WRITES_TREND]) {
      notStanding[key] = currentProblem;
    }
  } else {
    record(STATEMENT_RESULT.ACTIVITY_SILENCE, activitySilence({ windows, referenceGeneration, firstCoveredDay }));
    const silenceStands = statements.some((s) => s.resultKey === STATEMENT_RESULT.ACTIVITY_SILENCE);
    // A silent week is "much quieter" too; saying both would say one thing
    // twice. While silence stands, the level question is answered by it.
    record(STATEMENT_RESULT.ACTIVITY_LEVEL, silenceStands
      ? { standing: false, reason: NOT_STANDING_REASON.SUPERSEDED }
      : activityLevel({ current, baseline, referenceGeneration, firstCoveredDay }));
    record(STATEMENT_RESULT.WRITES_TREND, writesTrend({ windows, referenceGeneration, firstCoveredDay }));
  }
  // The profile describes covered days; it does not compare windows, so a gap
  // in the current week does not silence it.
  record(STATEMENT_RESULT.ACTIVITY_HOURS, activityHours({ days, hourly, computedThrough: through }));

  let status;
  if (statements.length > 0) status = STATUS_TOKEN.STATEMENTS;
  else if (currentProblem === NOT_STANDING_REASON.HISTORY_GAP || currentProblem === NOT_STANDING_REASON.SOURCE_UNAVAILABLE) status = STATUS_TOKEN.HISTORY_GAP;
  else if (currentProblem === NOT_STANDING_REASON.GENERATION_CHANGED) status = STATUS_TOKEN.GENERATION_CHANGED;
  else if (currentProblem === NOT_STANDING_REASON.INSUFFICIENT_HISTORY) status = STATUS_TOKEN.INSUFFICIENT_HISTORY;
  else {
    const reasons = Object.values(notStanding);
    if (reasons.includes(NOT_STANDING_REASON.GENERATION_CHANGED)) status = STATUS_TOKEN.GENERATION_CHANGED;
    else if (reasons.includes(NOT_STANDING_REASON.HISTORY_GAP) || reasons.includes(NOT_STANDING_REASON.SOURCE_UNAVAILABLE)) status = STATUS_TOKEN.HISTORY_GAP;
    else if (reasons.includes(NOT_STANDING_REASON.INSUFFICIENT_HISTORY)) status = STATUS_TOKEN.INSUFFICIENT_HISTORY;
    else if (reasons.every((r) => r === NOT_STANDING_REASON.NOTHING_TO_COMPARE)) status = STATUS_TOKEN.NOTHING_TO_COMPARE;
    else status = STATUS_TOKEN.NOTHING_UNUSUAL;
  }

  return { status, statements, notStanding, context };
}
