// COMMAND PANEL V2 — Phase 5d. The interpretation layer, as a bound consumer.
//
// The second fire truck. It attaches to a Verse's hydrant, asks for the
// `rollups` class, folds what comes out into its own persisted series, reads
// that series back through the same hydrant, compares the most recent complete
// week against the Verse's own previous four, and publishes a SMALL number of
// statements — or none, and the reason for none.
//
// IT DOES NOT KNOW WHAT RECIPE IT IS DRAWING FROM. The served items carry a
// metric key, a coordinate, an aggregate and an opaque generation token; the
// fold recognises two SHAPES (the request counter and the declared write-kind
// health signals) and ignores everything else.
//
// ─── ONE CYCLE ──────────────────────────────────────────────────────────────
//
//   pull → fold → publish series → acknowledge → (if caught up) read own
//   series → interpret → publish statements and status.
//
// A failed series publish does NOT acknowledge, so the same buckets are served
// again next time — at-least-once is the outlet's property, and the series
// upsert is idempotent, so a re-served bucket writes the same row. Statements
// are computed only once the tap is caught up: a baseline over a half-consumed
// window would be a statement about a week that is not all there yet.
//
// ─── A GAP IS ACKNOWLEDGED, AND SAID ────────────────────────────────────────
//
// Moderation leaves a replay gap for a human, because content nobody reviewed
// is a human's problem. History is a rolling window: a service that was away
// past the replay window has lost a past it cannot recover and should say so —
// so the runner acknowledges the gap, the tap keeps the receipt
// (`gapMissedFrom/Through`), every statement is withdrawn with reason
// `history_gap`, and the status says `history_gap` until a clean window exists
// again. Nothing is computed across the hole.

import { logger as defaultLogger } from "../../shared/logger.js";
import { VALUE_STATE } from "../../roraArch/contracts/valueState.js";
import { serviceOutlet as defaultOutlet } from "../serviceOutlet/serviceOutletService.js";
import {
  DATA_CLASS,
  PULL_STATE,
  RESULT_BUCKET_KIND,
  dataClassDescriptor,
} from "../serviceOutlet/serviceOutletContract.js";
import {
  INTERPRETATION_RESULT,
  INTERPRETATION_SERVICE_KEY,
  NOT_STANDING_REASON,
  SERIES_RESULT,
  STATEMENT_EVIDENCE,
  STATEMENT_RESULT_KEYS,
  STATUS_TOKEN,
} from "./interpretationServiceDeclaration.js";
import {
  DAY_MS,
  addMs,
  foldRollupItems,
  generationRow,
  mergeGenerationTokens,
  utcDayStart,
  utcHourStart,
} from "./interpretationFold.js";
import { LOOKBACK_DAYS, interpret, lastCompleteDay } from "./interpretationBaselines.js";

export const RUN_STATE = Object.freeze({
  REFUSED: "refused",
  THROTTLED: "throttled",
  GAP: "gap",
  FAILED: "failed",
  CATCHING_UP: "catching_up",
  INTERPRETED: "interpreted",
});

export function createInterpretationServiceRunner({
  outlet = defaultOutlet,
  logger = defaultLogger,
  clock = () => new Date(),
} = {}) {
  const nowIso = () => new Date(clock()).toISOString();
  const settleMs = dataClassDescriptor(DATA_CLASS.ROLLUPS).settleMs;
  const SERVICE = INTERPRETATION_SERVICE_KEY;
  const CLASS = DATA_CLASS.ROLLUPS;

  // ── Result shapes ─────────────────────────────────────────────────────────

  function okCurrent(resultKey, value, computedAt, coversFrom = null, coversTo = null) {
    return {
      resultKey, bucketKind: RESULT_BUCKET_KIND.CURRENT, valueState: VALUE_STATE.OK,
      value, computedAt, coversFrom, coversTo,
    };
  }

  function unavailableCurrent(resultKey, reason, computedAt) {
    return { resultKey, bucketKind: RESULT_BUCKET_KIND.CURRENT, valueState: VALUE_STATE.UNAVAILABLE, reason, computedAt };
  }

  // A statement that does not stand is `not_applicable` with the reason it does
  // not, never absent (absence would be indistinguishable from "never
  // computed") and never a token that reads as a claim.
  function withdrawnCurrent(resultKey, reason, computedAt) {
    return { resultKey, bucketKind: RESULT_BUCKET_KIND.CURRENT, valueState: VALUE_STATE.NOT_APPLICABLE, reason, computedAt };
  }

  function withdrawnStatements(reason, computedAt) {
    const rows = [];
    for (const key of STATEMENT_RESULT_KEYS) {
      rows.push(withdrawnCurrent(key, reason, computedAt));
      for (const evidenceKey of Object.values(STATEMENT_EVIDENCE[key])) {
        rows.push(withdrawnCurrent(evidenceKey, reason, computedAt));
      }
    }
    return rows;
  }

  function statementRows(outcome, computedAt) {
    const rows = [];
    for (const key of STATEMENT_RESULT_KEYS) {
      const standing = outcome.statements.find((s) => s.resultKey === key);
      if (standing) {
        rows.push(okCurrent(key, standing.token, computedAt, standing.coversFrom, standing.coversTo));
        for (const e of standing.evidence) rows.push(okCurrent(e.resultKey, e.value, computedAt, e.coversFrom, e.coversTo));
      } else {
        const reason = outcome.notStanding[key] || NOT_STANDING_REASON.NOTHING_UNUSUAL;
        rows.push(withdrawnCurrent(key, reason, computedAt));
        for (const evidenceKey of Object.values(STATEMENT_EVIDENCE[key])) {
          rows.push(withdrawnCurrent(evidenceKey, reason, computedAt));
        }
      }
    }
    return rows;
  }

  async function publish(verseId, results) {
    return outlet.publishResults({ verseId, serviceKey: SERVICE, results });
  }

  // ── Reading the service's own series back ─────────────────────────────────

  async function readSeries({ verseId, computedThrough }) {
    const from = addMs(computedThrough, -(LOOKBACK_DAYS - 1) * DAY_MS);
    const to = addMs(computedThrough, DAY_MS);
    const [hourlyRead, dailyRead] = await Promise.all([
      outlet.readOwnResults({
        verseId, serviceKey: SERVICE,
        resultKeys: [SERIES_RESULT.ACTIVITY_EVENTS, SERIES_RESULT.WRITES_SUCCEEDED],
        bucketKinds: [RESULT_BUCKET_KIND.HOUR], from, to,
      }),
      outlet.readOwnResults({
        verseId, serviceKey: SERVICE,
        resultKeys: [SERIES_RESULT.COVERAGE, SERIES_RESULT.GENERATION],
        bucketKinds: [RESULT_BUCKET_KIND.DAY], from, to,
      }),
    ]);
    if (!hourlyRead.ok) return { ok: false, reason: hourlyRead.reason };
    if (!dailyRead.ok) return { ok: false, reason: dailyRead.reason };
    if (hourlyRead.truncated || dailyRead.truncated) return { ok: false, reason: "series_truncated" };

    // EVERY KEY IS RE-CANONICALISED ON THE WAY IN. The service writes
    // `2026-08-10T10:00:00.000Z`; PostgREST returns the same timestamptz as
    // `2026-08-10T10:00:00+00:00`. A map keyed by the stored string would never
    // match the lookups below, and every day would read as unobserved — which is
    // exactly what the first live run of this service produced, after an
    // in-memory store that echoed the written string had passed every test.
    const hourly = { activity: new Map(), writes: new Map() };
    for (const row of hourlyRead.results) {
      const target = row.resultKey === SERIES_RESULT.ACTIVITY_EVENTS ? hourly.activity
        : row.resultKey === SERIES_RESULT.WRITES_SUCCEEDED ? hourly.writes : null;
      if (target) target.set(utcHourStart(row.bucketStart), row.envelope);
    }
    const coverage = new Set();
    const generation = new Map();
    let earliestCoverage = null;
    for (const row of dailyRead.results) {
      const day = utcDayStart(row.bucketStart);
      if (row.resultKey === SERIES_RESULT.COVERAGE && row.envelope.state === VALUE_STATE.OK) {
        coverage.add(day);
        if (!earliestCoverage || day < earliestCoverage) earliestCoverage = day;
      }
      if (row.resultKey === SERIES_RESULT.GENERATION && row.envelope.state === VALUE_STATE.OK) {
        generation.set(day, String(row.envelope.value));
      }
    }
    return { ok: true, hourly, coverage, generation, earliestCoverage, from, to };
  }

  async function readStoredHistorySince(verseId) {
    const read = await outlet.readOwnResults({
      verseId, serviceKey: SERVICE,
      resultKeys: [INTERPRETATION_RESULT.HISTORY_SINCE], bucketKinds: [RESULT_BUCKET_KIND.CURRENT],
    });
    if (!read.ok) return null;
    const row = read.results.find((r) => r.resultKey === INTERPRETATION_RESULT.HISTORY_SINCE);
    return row?.envelope?.state === VALUE_STATE.OK ? Number(row.envelope.value) : null;
  }

  // ── One cycle ─────────────────────────────────────────────────────────────

  /**
   * Pull, fold, persist, acknowledge, and — when caught up — interpret.
   * Never throws. Every non-served pull state passes straight through.
   */
  async function runOnce({ verseId }) {
    const pull = await outlet.pull({ verseId, serviceKey: SERVICE, classKey: CLASS });
    if (!pull.ok) return { ok: false, state: RUN_STATE.REFUSED, reason: pull.reason };
    if (pull.state === PULL_STATE.THROTTLED) {
      return { ok: true, state: RUN_STATE.THROTTLED, retryAfterMs: pull.retryAfterMs ?? null };
    }

    if (pull.state === PULL_STATE.GAP) {
      const acked = await outlet.acknowledgeGap({ verseId, serviceKey: SERVICE, classKey: CLASS });
      if (!acked.ok) logger.warn({ verseId, reason: acked.reason }, "Interpretation gap acknowledgement refused");
      const computedAt = nowIso();
      const rows = [
        okCurrent(INTERPRETATION_RESULT.STATUS, STATUS_TOKEN.HISTORY_GAP, computedAt, pull.missedFrom ?? null, pull.missedThrough ?? null),
        okCurrent(INTERPRETATION_RESULT.LAST_RUN_AT, Date.parse(computedAt), computedAt),
        ...withdrawnStatements(NOT_STANDING_REASON.HISTORY_GAP, computedAt),
      ];
      const published = await publish(verseId, rows);
      if (!published.ok) logger.warn({ verseId, reason: published.reason }, "Interpretation gap status publish refused");
      return {
        ok: true, state: RUN_STATE.GAP, gapAcknowledged: acked.ok === true,
        missedFrom: pull.missedFrom ?? null, missedThrough: pull.missedThrough ?? null,
        publishedResults: published.ok ? rows.length : 0,
      };
    }

    const items = Array.isArray(pull.items) ? pull.items : [];
    const runAt = nowIso();
    const folded = foldRollupItems(items, { runAt });

    // A day's twenty-four hour buckets may arrive across batches, so the day's
    // generation token is MERGED with what is already stored: one generation
    // then another is `mixed`, and a mixed day is never in a baseline.
    let generationRows = [];
    if (folded.generationByDay.size > 0) {
      const days = [...folded.generationByDay.keys()].sort();
      const stored = await outlet.readOwnResults({
        verseId, serviceKey: SERVICE, resultKeys: [SERIES_RESULT.GENERATION],
        bucketKinds: [RESULT_BUCKET_KIND.DAY], from: days[0], to: addMs(days.at(-1), DAY_MS),
      });
      if (!stored.ok) return { ok: false, state: RUN_STATE.FAILED, step: "generation_read", reason: stored.reason };
      const existing = new Map(stored.results
        .filter((r) => r.envelope.state === VALUE_STATE.OK)
        .map((r) => [utcDayStart(r.bucketStart), String(r.envelope.value)]));
      generationRows = days.map((day) => generationRow({
        day, computedAt: runAt,
        token: mergeGenerationTokens(existing.get(day) || null, folded.generationByDay.get(day)),
      }));
    }

    const seriesPublished = await publish(verseId, [...folded.rows, ...generationRows]);
    if (!seriesPublished.ok) {
      logger.warn({ verseId, reason: seriesPublished.reason }, "Interpretation series publish refused; nothing acknowledged");
      return { ok: false, state: RUN_STATE.FAILED, step: "series_publish", reason: seriesPublished.reason };
    }

    let acknowledged = null;
    if (pull.throughCursor) {
      const ack = await outlet.acknowledge({ verseId, serviceKey: SERVICE, classKey: CLASS, position: pull.throughCursor });
      if (!ack.ok) {
        logger.warn({ verseId, reason: ack.reason }, "Interpretation cursor acknowledgement refused");
        return { ok: false, state: RUN_STATE.FAILED, step: "acknowledge", reason: ack.reason };
      }
      acknowledged = { seq: ack.cursorSeq, at: ack.cursorAt };
    }

    if (pull.moreAvailable === true) {
      const computedAt = nowIso();
      const published = await publish(verseId, [
        okCurrent(INTERPRETATION_RESULT.STATUS, STATUS_TOKEN.CATCHING_UP, computedAt),
        okCurrent(INTERPRETATION_RESULT.LAST_RUN_AT, Date.parse(computedAt), computedAt),
      ]);
      if (!published.ok) logger.warn({ verseId, reason: published.reason }, "Interpretation catching-up status refused");
      return {
        ok: true, state: RUN_STATE.CATCHING_UP, served: items.length, seriesRows: folded.rows.length,
        acknowledged, moreAvailable: true,
      };
    }

    // ── Caught up: interpret ─────────────────────────────────────────────────
    // The horizon is the PULL's, and the settle is the CLASS's. Neither is the
    // wall clock, so the last complete day cannot drift from what the producer
    // could actually have served.
    const computedThrough = lastCompleteDay({ servedThrough: pull.servedThrough || runAt, settleMs });
    const series = await readSeries({ verseId, computedThrough });
    if (!series.ok) return { ok: false, state: RUN_STATE.FAILED, step: "series_read", reason: series.reason };

    const outcome = interpret({
      hourly: series.hourly, coverage: series.coverage, generation: series.generation, computedThrough,
    });
    const computedAt = nowIso();

    const storedSince = await readStoredHistorySince(verseId);
    const earliestServed = items.reduce((earliest, item) => {
      const t = Date.parse(item?.bucketStart);
      return Number.isFinite(t) && (earliest == null || t < earliest) ? t : earliest;
    }, null);
    const sinceCandidates = [storedSince, earliestServed, series.earliestCoverage ? Date.parse(series.earliestCoverage) : null]
      .filter((value) => Number.isFinite(value) && value > 0);
    const historySince = sinceCandidates.length ? Math.min(...sinceCandidates) : null;

    const { currentWindow } = outcome.context;
    const rows = [
      okCurrent(INTERPRETATION_RESULT.STATUS, outcome.status, computedAt, currentWindow.from, currentWindow.to),
      okCurrent(INTERPRETATION_RESULT.STATEMENTS, outcome.statements.length, computedAt, currentWindow.from, currentWindow.to),
      historySince != null
        ? okCurrent(INTERPRETATION_RESULT.HISTORY_SINCE, historySince, computedAt)
        : unavailableCurrent(INTERPRETATION_RESULT.HISTORY_SINCE, "no_history", computedAt),
      okCurrent(INTERPRETATION_RESULT.HISTORY_DAYS, outcome.context.historyDays, computedAt, series.from, series.to),
      okCurrent(INTERPRETATION_RESULT.COMPUTED_THROUGH, Date.parse(addMs(computedThrough, DAY_MS)), computedAt),
      okCurrent(INTERPRETATION_RESULT.LAST_RUN_AT, Date.parse(computedAt), computedAt),
      ...statementRows(outcome, computedAt),
    ];
    const published = await publish(verseId, rows);
    if (!published.ok) {
      logger.warn({ verseId, reason: published.reason }, "Interpretation publish refused");
      return { ok: false, state: RUN_STATE.FAILED, step: "interpretation_publish", reason: published.reason };
    }

    return {
      ok: true,
      state: RUN_STATE.INTERPRETED,
      served: items.length,
      seriesRows: folded.rows.length,
      acknowledged,
      computedThrough,
      status: outcome.status,
      statements: outcome.statements.map((s) => ({ resultKey: s.resultKey, token: s.token })),
      notStanding: outcome.notStanding,
      historyDays: outcome.context.historyDays,
      historySince,
      publishedResults: rows.length,
    };
  }

  return Object.freeze({ runOnce });
}

export const interpretationServiceRunner = createInterpretationServiceRunner();
