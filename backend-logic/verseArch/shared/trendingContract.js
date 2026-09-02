/**
 * Trending contract — Phase 0 of the Aesthetic + Self-Verse data pipeline
 * reconstruction.
 *
 * WHY TRENDING IS BEING REDEFINED RATHER THAN RELOCATED
 *
 * The surface called "Trending" today is not a trending contract. It ranks:
 *
 *     66%  legacy aesthetic_vec / taste_vec affinity   (viewer taste)
 *     22%  pool-normalized LIFETIME likes/comments/views
 *     12%  exponential decay on creation time
 *
 * Three things are wrong with that, all measured:
 *
 *   - The dominant term is dead on new content. The evolved worker writes
 *     img_emb/txt_emb/top_aesthetics but leaves `aesthetic_vec` empty: 21 of 21
 *     rows in the newest month are `{}`. Those posts score ZERO on the 66%
 *     term, so the ordering collapses toward the remaining terms.
 *   - Lifetime totals are not momentum. A post with 3 likes accrued over six
 *     months outranks one with 3 likes in an hour.
 *   - Viewer taste has no business in a surface named "Trending". A trending
 *     rail should be able to show a user something popular that they personally
 *     would not have been recommended.
 *
 * WHAT THIS FILE IS
 *
 * The declared contract: windows, event weights, eligibility, floors and the
 * degradation rules. It is data, not logic, so the SQL momentum query, the
 * handler and the tests all read the SAME numbers rather than each hard-coding
 * their own copy.
 *
 * ── CALIBRATION EVIDENCE (measured live, 2026-09-02) ────────────────────────
 *
 * verse_feed_events, verse_type='aesthetics':
 *
 *     window   events   distinct posts   distinct actors
 *     24h        206         151               1
 *     48h        206         151               1
 *     7d         268         173               1
 *     14d        293         195               1
 *     30d        375         265               1
 *
 * Event types present in the last 14 days: `view` (288), `open` (5).
 * Nothing else — no like/save/comment/share rows reach verse_feed_events.
 *
 * Whole-platform engagement: 73 of 2,989 aesthetic posts have ANY like (2.4%),
 * 38 have any comment (1.3%). Totals: 102 likes, 63 comments.
 *
 * Two conclusions follow directly, and they are why the constants below look
 * the way they do:
 *
 *   1. A 24h window contains 206 events from ONE actor. That is not a trend,
 *      it is one person browsing. The floors below will NOT be met today, and
 *      `insufficient_signal` is the correct, honest current answer.
 *   2. The 7d window is chosen as the primary rather than 24h purely because
 *      the shorter window adds no information at current density (206 vs 206
 *      events at 24h and 48h). The window is a declared constant precisely so
 *      it can be shortened as supply grows, without touching query logic.
 *
 * ── A NOTE ON IMPRESSION-BASED NORMALIZATION ───────────────────────────────
 *
 * `verse_feed_impressions` is written by the feed on every request, which makes
 * it a poor exposure denominator until organic traffic dominates: at the time
 * of writing, all 4,140 rows belong to a single user id and were produced
 * within a two-hour benchmarking window. Exposure normalization is therefore
 * specified here but gated behind MIN_IMPRESSIONS_FOR_NORMALIZATION, and the
 * response must report which mode was used.
 */

export const TRENDING_CONTRACT_VERSION = 1;

/**
 * Windows. `primary` is the momentum window; `baseline` is the longer window a
 * post's own recent rate is compared against, so "trending" means accelerating
 * rather than merely popular.
 */
export const TRENDING_WINDOWS = Object.freeze({
  primaryHours: 168,   // 7d — see calibration note; shorten as supply grows
  baselineHours: 720,  // 30d
});

/**
 * Event weights. Only event types that actually occur are weighted; unknown
 * types contribute 0 rather than a default, so a new event type cannot silently
 * start influencing the rail before anyone has decided what it is worth.
 *
 * `view` is deliberately low: it is the only high-volume signal, and letting it
 * dominate would reproduce the "impressions are the ranking" failure.
 */
export const TRENDING_EVENT_WEIGHTS = Object.freeze({
  view: 0.05,
  open: 0.30,
  like: 1.00,
  save: 1.20,
  comment: 1.50,
  share: 2.00,
});

/** Half-life applied to momentum, in hours. Applied in SQL against now(). */
export const TRENDING_RECENCY_HALF_LIFE_HOURS = 48;

/**
 * Floors. Below these the rail returns `insufficient_signal` rather than a
 * confident ordering. Both are required: a single very active post should not
 * make a rail, and a rail of one-event posts is noise.
 */
export const TRENDING_FLOORS = Object.freeze({
  /** Minimum weighted momentum for a single post to be eligible at all. */
  minPostMomentum: 1.0,
  /** Minimum number of eligible posts before the rail may render at all. */
  minEligiblePosts: 8,
  /** Minimum distinct actors contributing in the primary window. Guards the
   *  measured "one actor produced every event" case, which no per-post
   *  threshold can catch. */
  minDistinctActors: 3,
});

/** Exposure normalization is only trustworthy with real impression supply. */
export const MIN_IMPRESSIONS_FOR_NORMALIZATION = 25;

/** Response state vocabulary. `insufficient_signal` is a first-class success
 *  state, not an error — the surface rendered correctly, there is simply not
 *  enough activity to claim a trend. */
export const TRENDING_STATES = Object.freeze({
  OK: "ok",
  INSUFFICIENT_SIGNAL: "insufficient_signal",
});

/** How momentum was computed, reported on every response so a reader never has
 *  to guess whether normalization was applied. */
export const TRENDING_SCORING_MODES = Object.freeze({
  NORMALIZED: "exposure_normalized",
  RAW: "raw_momentum",
});

/**
 * Eligibility.
 *
 * `rora_posts.created_at` is `timestamp WITHOUT time zone`, and PostgREST
 * serializes it with no timezone designator ("2026-09-02T00:02:37.849098").
 * Per the ECMAScript spec a date-time string without an offset is parsed as
 * LOCAL time, so on a non-UTC process `new Date(...)` shifts it by the offset.
 * A post can then appear to be in the future, and the old scoring clamps age at
 * `Math.max(0, ...)` → age 0 → `exp(0)` → MAXIMUM recency. That is the measured
 * cause of future-dated posts dominating the rail.
 *
 * The rule: eligibility is evaluated in SQL against `now()`, and a post whose
 * eligibility time is in the future is EXCLUDED and counted as an anomaly. It
 * is never ranked, and never ranked at maximum recency.
 *
 * `publishedAtField` names the column that decides eligibility. If a real
 * scheduled-publish column is introduced later, changing it here is the only
 * edit required.
 */
export const TRENDING_ELIGIBILITY = Object.freeze({
  publishedAtField: "created_at",
  excludeFuture: true,
  /** Grace for benign clock skew between app and database hosts. */
  futureToleranceSeconds: 60,
});

/**
 * Taste is NOT an input to Trending. Kept as an explicit, asserted constant so
 * that reintroducing personalization is a visible edit to a named contract
 * rather than an accident inside a scoring expression.
 *
 * A personalized popular surface remains legitimate — it is simply a different
 * surface with an honest name (`popular_for_you`), not this one.
 */
export const TRENDING_USES_VIEWER_TASTE = false;

/**
 * Decide the rail's state from measured supply.
 *
 * Pure and dependency-free so both the handler and the contract tests can call
 * it with the same inputs and expect the same answer.
 */
export function evaluateTrendingSupply({
  eligiblePosts = 0,
  distinctActors = 0,
  impressionsInWindow = 0,
} = {}) {
  const enoughPosts = Number(eligiblePosts) >= TRENDING_FLOORS.minEligiblePosts;
  const enoughActors = Number(distinctActors) >= TRENDING_FLOORS.minDistinctActors;
  const normalized = Number(impressionsInWindow) >= MIN_IMPRESSIONS_FOR_NORMALIZATION;

  if (!enoughPosts || !enoughActors) {
    return {
      state: TRENDING_STATES.INSUFFICIENT_SIGNAL,
      scoringMode: null,
      reason: !enoughPosts ? "not_enough_eligible_posts" : "not_enough_distinct_actors",
      observed: { eligiblePosts, distinctActors, impressionsInWindow },
    };
  }

  return {
    state: TRENDING_STATES.OK,
    scoringMode: normalized ? TRENDING_SCORING_MODES.NORMALIZED : TRENDING_SCORING_MODES.RAW,
    reason: null,
    observed: { eligiblePosts, distinctActors, impressionsInWindow },
  };
}

/** Weight lookup that refuses to invent a default for unknown event types. */
export function trendingEventWeight(eventType) {
  const key = String(eventType || "").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(TRENDING_EVENT_WEIGHTS, key)
    ? TRENDING_EVENT_WEIGHTS[key]
    : 0;
}
