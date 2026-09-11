/**
 * Explore section state machine — Phase 0 of the Aesthetic + Self-Verse data
 * pipeline reconstruction.
 *
 * WHY
 *
 * Desktop Explore renders hard-coded demo seeds (`FALLBACK_SEEDS`) whenever the
 * taste row is empty — which includes while `loading === true`, on a successful
 * empty result, AND on request failure. The user cannot tell "still loading"
 * from "nothing here" from "the request failed", and in all three cases they
 * are shown fabricated content that looks like real data. Stale results also
 * persist across a refresh without being labelled.
 *
 * Separately, desktop Explore and the desktop feed have no abort or sequence
 * guard, so a slow earlier response can overwrite a newer one. (The Tracker
 * compact card, overlay and phone tracker already do this correctly with
 * monotonic request-sequence guards — that is the pattern to copy.)
 *
 * THE CONTRACT
 *
 * Every Explore section is in exactly one state, and each state has one honest
 * rendering. Demo/placeholder content is never a state.
 *
 * This module lives in `shared/` because both the backend response envelope and
 * the frontend renderer must agree on the vocabulary; a section's state is part
 * of the API contract, not a local UI detail.
 */

export const EXPLORE_SECTION_STATE = Object.freeze({
  /** No data yet. Renders a neutral skeleton. NEVER demo data. */
  LOADING: "loading",
  /** Real data present. */
  SUCCESS: "success",
  /** The request succeeded and there is genuinely nothing. Renders an honest
   *  empty / "still growing" state — not a fallback, not a skeleton. */
  SUCCESS_EMPTY: "success_empty",
  /** The request failed. Renders an explicit error with retry. NEVER content
   *  that looks successful. */
  ERROR: "error",
  /** Previous data is being refreshed. Prior results may remain ONLY while
   *  labelled stale AND still bound to the same selection. */
  STALE_REFRESH: "stale_refresh",
});

/** The independently-rendering Explore lanes. Each owns its own state; the
 *  browser never waits for the slowest one. */
export const EXPLORE_SECTIONS = Object.freeze({
  TRENDING: "trending",
  DISCOVERY: "discovery",
  STYLES: "styles",
  TASTE: "taste",
});

/**
 * States in which a section may render content.
 *
 * `LOADING`, `SUCCESS_EMPTY` and `ERROR` are content-free by contract. This set
 * is the single place that rule is expressed, so a renderer cannot decide to
 * "just show something" in one of them.
 */
const CONTENT_BEARING = new Set([
  EXPLORE_SECTION_STATE.SUCCESS,
  EXPLORE_SECTION_STATE.STALE_REFRESH,
]);

export function mayRenderContent(state) {
  return CONTENT_BEARING.has(state);
}

/**
 * Derive a section's state from what actually happened.
 *
 * Order matters and encodes the rules:
 *   - an error is an error even if stale data is held, so it can never be
 *     disguised as success;
 *   - a refresh that still holds same-selection data is STALE_REFRESH, not
 *     LOADING, so the UI can keep showing it — labelled;
 *   - a completed request with zero items is SUCCESS_EMPTY, never LOADING, so
 *     it cannot fall through to a placeholder.
 */
export function deriveSectionState({
  loading = false,
  error = null,
  items = null,
  hasPreviousData = false,
  selectionChanged = false,
} = {}) {
  if (error) return EXPLORE_SECTION_STATE.ERROR;

  if (loading) {
    // Prior results survive a refresh only while they still describe the same
    // selection. A changed selection makes them wrong, not merely stale.
    if (hasPreviousData && !selectionChanged) return EXPLORE_SECTION_STATE.STALE_REFRESH;
    return EXPLORE_SECTION_STATE.LOADING;
  }

  if (!Array.isArray(items)) return EXPLORE_SECTION_STATE.LOADING;
  return items.length > 0
    ? EXPLORE_SECTION_STATE.SUCCESS
    : EXPLORE_SECTION_STATE.SUCCESS_EMPTY;
}

/**
 * Build the per-section envelope the API returns.
 *
 * Independent lanes need per-section status precisely so one slow or failing
 * lane cannot describe the others: measured today, `/aesthetic/discovery`
 * completed in ~1.7 s while `/aesthetics/explore` took ~6.7 s and the phone UI
 * waited for both before rendering either.
 */
export function buildSectionEnvelope({
  section,
  state,
  items = [],
  reason = null,
  meta = null,
} = {}) {
  return {
    section,
    state,
    items: mayRenderContent(state) ? items : [],
    reason,
    ...(meta ? { meta } : {}),
  };
}

/**
 * Monotonic request sequencing.
 *
 * Guards the measured race: without it, an older in-flight Explore or feed
 * response can overwrite newer state after a selection change.
 *
 *     const seq = createRequestSequencer();
 *     const ticket = seq.next();
 *     const data = await fetchThing();
 *     if (!seq.isCurrent(ticket)) return;   // a newer request superseded this
 *     applyState(data);
 *
 * Deliberately tiny and dependency-free so it can be used identically on both
 * sides, and paired with an AbortController rather than replacing one — the
 * sequencer prevents stale application, the abort saves the work.
 */
export function createRequestSequencer() {
  let current = 0;
  return {
    next() {
      current += 1;
      return current;
    },
    isCurrent(ticket) {
      return ticket === current;
    },
    get value() {
      return current;
    },
  };
}
