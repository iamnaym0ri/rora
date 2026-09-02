/**
 * Feed observability envelope — Phase 0 of the Aesthetic + Self-Verse data
 * pipeline reconstruction.
 *
 * The reconstruction's whole premise is measurable: the Aesthetic Feed moves
 * ~10.5 MB across ~13 blocking provider round trips for a page of 30, against
 * a pool query the database answers in 35 ms. Every later phase claims to
 * reduce one of those numbers. This module is how that claim is checked —
 * it is deliberately added BEFORE any behavior changes, so the before/after
 * comparison is made with one instrument rather than two.
 *
 * Design constraints:
 *
 *   - Cheap. A read path that is already too slow must not be measured with
 *     something expensive. Everything here is integer arithmetic and one log
 *     line per request.
 *   - Never throws. Observability that can fail a request is worse than no
 *     observability. Every public method is guarded.
 *   - No verbose per-operation logging in normal production. One compact
 *     structured summary per request, which is what §19 of the brief asks for.
 *   - No behavior change. Nothing here influences what a handler returns.
 *
 * Usage:
 *
 *     const obs = beginFeedObservation({ surface: "getFeed", traceId, verseType });
 *     const posts = await obs.track("pool", () => fetchPool(), { rows: (r) => r.length });
 *     obs.count("candidates", candidates.length);
 *     obs.bytes(responseBytes);
 *     obs.finish();                       // emits the single summary line
 *
 * The stage names are intentionally the vocabulary of §19 of the brief
 * (candidate selection, hydration, visibility filter, vector/RPC, related,
 * secondary enrichment) so a reader can line the output up against the plan.
 */

import { logger } from "../../shared/logger.js";

/** Stage names the reconstruction reports on. Free-form names are allowed;
 *  these exist so the common ones are spelled consistently across handlers. */
export const FEED_STAGES = Object.freeze({
  SUBACCOUNT: "subaccount",
  CANDIDATE_SELECTION: "candidateSelection",
  POOL: "pool",
  VISIBILITY: "visibilityFilter",
  MODERATION: "moderation",
  FEATURES: "features",
  VECTOR: "vector",
  TASTE: "taste",
  IMPRESSIONS: "impressions",
  HYDRATION: "hydration",
  RELATED: "related",
  BREAKDOWN: "breakdown",
  SECONDARY: "secondaryEnrichment",
  SERIALIZATION: "serialization",
});

const MAX_TRACKED_STAGES = 40;

function safeNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

class FeedObservation {
  constructor({ surface, traceId, verseType, verseId, mode, userId }) {
    this.surface = String(surface || "unknown");
    this.traceId = traceId || null;
    this.verseType = verseType || null;
    this.verseId = verseId ?? null;
    this.mode = mode || null;
    this.userId = userId ?? null;

    this.startedAt = Date.now();
    this.stages = new Map();
    // Provider round trips are counted rather than timed individually: the
    // count is the number the reconstruction is trying to reduce, and counting
    // is free where timing every call would not be.
    this.providerRoundTrips = 0;
    this.counters = Object.create(null);
    this.responseBytes = null;
    this.finished = false;
  }

  /** Record a stage's elapsed time. Repeat calls for the same stage accumulate,
   *  which is what we want for chunked or retried work. */
  addStage(name, ms, { roundTrips = 0 } = {}) {
    try {
      if (!name) return;
      if (!this.stages.has(name) && this.stages.size >= MAX_TRACKED_STAGES) return;
      const prev = this.stages.get(name) || { ms: 0, calls: 0 };
      prev.ms += safeNumber(ms);
      prev.calls += 1;
      this.stages.set(name, prev);
      this.providerRoundTrips += safeNumber(roundTrips);
    } catch {
      /* observability must never throw */
    }
  }

  /**
   * Time an async operation and attribute it to a stage.
   *
   * `roundTrips` defaults to 1 because the overwhelming majority of tracked
   * operations are a single provider call; chunked helpers pass their real
   * chunk count so the round-trip total stays honest.
   */
  async track(name, fn, { roundTrips = 1, rows = null } = {}) {
    const t0 = Date.now();
    try {
      const result = await fn();
      this.addStage(name, Date.now() - t0, { roundTrips });
      if (typeof rows === "function") {
        try { this.count(`${name}.rows`, rows(result)); } catch { /* ignore */ }
      }
      return result;
    } catch (err) {
      // A failed call still consumed time and a round trip; recording it is the
      // difference between "the stage was slow" and "the stage is missing".
      this.addStage(name, Date.now() - t0, { roundTrips });
      this.count(`${name}.errors`, 1);
      throw err;
    }
  }

  /** Record a countable quantity (candidate rows, widening passes, cache hits). */
  count(name, value = 1) {
    try {
      if (!name) return;
      this.counters[name] = safeNumber(this.counters[name]) + safeNumber(value);
    } catch {
      /* observability must never throw */
    }
  }

  /** Record the serialized response size, the headline payload budget number. */
  bytes(value) {
    try {
      const n = safeNumber(value);
      if (n > 0) this.responseBytes = n;
    } catch {
      /* observability must never throw */
    }
  }

  /** Build the summary without emitting it (used by tests and by finish()). */
  summary() {
    const totalMs = Date.now() - this.startedAt;
    const stages = {};
    let slowestStage = null;
    let slowestMs = -1;
    for (const [name, entry] of this.stages) {
      stages[name] = entry.calls > 1 ? { ms: entry.ms, calls: entry.calls } : entry.ms;
      if (entry.ms > slowestMs) {
        slowestMs = entry.ms;
        slowestStage = name;
      }
    }
    return {
      surface: this.surface,
      traceId: this.traceId,
      verseType: this.verseType,
      verseId: this.verseId,
      mode: this.mode,
      totalMs,
      providerRoundTrips: this.providerRoundTrips,
      responseBytes: this.responseBytes,
      slowestStage,
      slowestStageMs: slowestMs >= 0 ? slowestMs : null,
      stages,
      counters: { ...this.counters },
    };
  }

  /** Emit exactly one structured line. Idempotent — a handler with several
   *  return paths can call this on each without producing duplicates. */
  finish(extra = null) {
    try {
      if (this.finished) return null;
      this.finished = true;
      const payload = this.summary();
      if (extra && typeof extra === "object") Object.assign(payload, extra);
      logger.info(payload, "feedObservation");
      return payload;
    } catch {
      return null;
    }
  }
}

/**
 * Start an observation. Always returns a usable object, even if the caller
 * passed nothing — handlers should never have to null-check the instrument.
 */
export function beginFeedObservation(context = {}) {
  return new FeedObservation(context);
}

/**
 * A no-op observation with the same shape, for code paths that want to accept
 * an optional observer without branching on its presence.
 */
export function nullFeedObservation() {
  const noop = new FeedObservation({ surface: "noop" });
  noop.finish = () => null;
  return noop;
}
