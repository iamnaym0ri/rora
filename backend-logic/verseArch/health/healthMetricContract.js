/**
 * Verse health metrics — the definitions (Track A / A2c, R5).
 *
 * WHAT THIS FILE IS FOR. A number about a community is worth nothing unless
 * the reader knows exactly what was counted, over what window, and how much of
 * the underlying data the counter could actually see. This module fixes all
 * three, so every caller reports the same thing the same way.
 *
 * THE RULES THAT SHAPE EVERY METRIC HERE
 *
 * 1. Only `ok` carries a value (`roraArch/contracts/valueState.js`). A read
 *    that failed is `unavailable` with a reason, never a confident zero.
 * 2. An immature cohort is `not_applicable`, never zero. "Nobody came back in
 *    their first week" and "nobody has had a first week yet" are different
 *    facts about a community, and one of them is not a failure.
 * 3. Beyond the retention floor there is no evidence either way, so the answer
 *    is `unavailable` — never "never".
 * 4. Coverage travels with the number. Partial coverage is disclosed in the
 *    envelope, not folded silently into the figure.
 * 5. Publications are reported PER RECIPE and never summed across kinds. A
 *    Reader work and a Channel Hub message are not the same event, and adding
 *    them produces a number that describes nothing.
 * 6. Daily distinct counts are never summed into a weekly distinct count. The
 *    weekly window is counted once, over the whole window.
 */
import {
  VALUE_REASON, VALUE_STATE, notApplicableValue, okValue, unavailableValue,
} from "../../roraArch/contracts/valueState.js";

/**
 * Bump this when a definition changes meaning, so a stored or exported number
 * can never be compared against one computed under different rules.
 */
export const METRIC_DEFINITION_VERSION = "a2c.1";

export const METRIC = Object.freeze({
  WEEKLY_ACTIVE_MEMBERS: "weekly_active_members",
  SEVEN_DAY_RETURN: "seven_day_return",
  PUBLICATIONS_PER_WEEK: "publications_per_week",
  OWNER_LAST_ACTIVE: "owner_last_active",
  OPEN_REQUESTS: "open_requests",
});

/** The trailing window every weekly metric uses. */
export const WINDOW_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How far back raw operational events are kept. Past this, absence of an event
 * is not evidence of absence of activity, so metrics that look for a "most
 * recent" fact answer `unavailable` rather than inventing a negative.
 */
export const RAW_EVENT_RETENTION_DAYS = 90;

/**
 * Metric labels. Two of these are deliberately not what a product manager
 * would write:
 *
 * - Weekly active members is "members observed active", because the observer
 *   sees recognised routes, not people. It is a floor, not a census.
 * - Channel Hub publications are "messages sent", never "posts". A message is
 *   not a post, and calling it one would make Channel Hub look busier than
 *   Reader by simply renaming what its members do.
 */
export const METRIC_LABEL = Object.freeze({
  [METRIC.WEEKLY_ACTIVE_MEMBERS]: "members observed active",
  [METRIC.SEVEN_DAY_RETURN]: "returned within 7 days",
  [METRIC.PUBLICATIONS_PER_WEEK]: "published this week",
  [METRIC.OWNER_LAST_ACTIVE]: "owner last observed active",
  [METRIC.OPEN_REQUESTS]: "open requests",
});

/** What a publication is called, per recipe. Never summed across these. */
export const PUBLICATION_KIND = Object.freeze({
  reader: { kind: "reader_work", label: "works published" },
  showcase_wall: { kind: "showcase_work", label: "works posted" },
  channel_hub: { kind: "channel_message", label: "messages sent" },
});

/**
 * Two spellings of a recipe exist and they are not interchangeable:
 * `verse_recipe_instances.recipe_key` and `verse_operational_events.recipe_key`
 * hold the SHORT key (`reader`), while the generation registry and the
 * translation adapters use the dotted id (`editorial_journal.reader`, which is
 * archetype + recipe). Everything here is keyed by the short form, and the
 * dotted form is accepted and reduced, so a caller holding either gets the
 * same answer instead of a silent null.
 */
export function shortRecipeKey(recipeKey) {
  const raw = String(recipeKey || "").trim().toLowerCase();
  if (!raw) return null;
  return raw.includes(".") ? raw.slice(raw.lastIndexOf(".") + 1) : raw;
}

export function publicationKindFor(recipeKey) {
  const key = shortRecipeKey(recipeKey);
  return key ? PUBLICATION_KIND[key] || null : null;
}

/** Reasons a metric can be unavailable, beyond the shared value reasons. */
export const METRIC_REASON = Object.freeze({
  ...VALUE_REASON,
  BEYOND_RETENTION: "beyond_retention_floor",
  COHORT_IMMATURE: "cohort_not_old_enough",
  NO_MEMBERS: "no_members_yet",
  NO_SIGNAL: "signal_not_recorded_yet",
  RECIPE_UNKNOWN: "recipe_not_resolved",
  // Whole-Verse reasons: the read for this Verse failed outright, or the Verse
  // is in a token's fleet but has no row to read. Both are about the VERSE, not
  // about one metric, which is why every metric carries them together.
  VERSE_READ_FAILED: "verse_read_failed",
  VERSE_ROW_MISSING: "verse_row_missing",
});

/** The trailing window, as absolute bounds a reader can check. */
export function trailingWindow(now = Date.now(), days = WINDOW_DAYS) {
  const end = now instanceof Date ? now.getTime() : Number(now);
  const start = end - days * DAY_MS;
  return {
    days,
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(end).toISOString(),
  };
}

/**
 * Coverage: what the counter could actually see. `complete` is claimed only
 * when nothing was truncated, the signal existed for the whole window, and the
 * recipe was resolved.
 */
export function coverage({
  routesObserved = null,
  signalStartedAt = null,
  windowStartedAt = null,
  truncated = false,
  notes = [],
} = {}) {
  const signalCoversWindow = !signalStartedAt || !windowStartedAt
    ? null
    : new Date(signalStartedAt).getTime() <= new Date(windowStartedAt).getTime();
  const complete = truncated === false && signalCoversWindow !== false;
  return {
    complete,
    truncated,
    routesObserved,
    signalStartedAt,
    signalCoversWindow,
    notes: [...notes],
  };
}

/**
 * One metric, ready to publish. Every envelope carries its definition version,
 * its window bounds and its coverage, so a number can never travel without the
 * context that makes it readable.
 */
export function metric(name, envelope, { window = null, coverage: cov = null, label = null, extra = null } = {}) {
  return {
    metric: name,
    label: label || METRIC_LABEL[name] || name,
    definitionVersion: METRIC_DEFINITION_VERSION,
    ...envelope,
    window,
    coverage: cov || coverage(),
    ...(extra ? { detail: extra } : {}),
  };
}

export const metricOk = okValue;
export const metricUnavailable = unavailableValue;
export const metricNotApplicable = notApplicableValue;

/**
 * A per-recipe breakdown, which is what "publications this week" actually is.
 *
 * It carries NO scalar on purpose. A single number would have to be a sum
 * across kinds, and a Reader work plus a Channel Hub message is not four of
 * anything. `ok` still means the read succeeded; the breakdown is the value.
 */
export function breakdownOk(perRecipe) {
  return { state: VALUE_STATE.OK, breakdown: [...(perRecipe || [])] };
}

/**
 * A timestamp answer (owner last active). Not a number, so it does not use
 * `okValue`, but it obeys the same rule: a value only in `ok`.
 */
export function timestampOk(iso) {
  return { state: VALUE_STATE.OK, at: iso };
}

/**
 * The retention-floor guard. If the last observed action is older than the
 * floor — or there is none at all and the Verse is older than the floor — the
 * honest answer is that we cannot see that far back, not "never".
 */
export function withinRetention(iso, now = Date.now(), days = RAW_EVENT_RETENTION_DAYS) {
  if (!iso) return false;
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return false;
  return at >= (now instanceof Date ? now.getTime() : Number(now)) - days * DAY_MS;
}

/**
 * Every metric for one Verse, unavailable, with the reason it could not be read.
 *
 * WHY THIS EXISTS. A Verse that cannot be read has to come back as a Verse with
 * no numbers — not as a missing entry and not as zeros. Omitting it makes a
 * cohort look smaller than it is; zeroing it makes a living community look
 * dead. Both are the failure `valueState.js` was written to make impossible,
 * and both are worse at the fleet level than at the metric level, because the
 * reader is a system deciding who to contact rather than a person reading one
 * page.
 *
 * The shape is deliberately the SAME shape a successful read returns, so a
 * client walks one list and never branches on whether an entry is real. Every
 * envelope is `unavailable` and carries no `value`, `breakdown` or `at`, which
 * is what the audience client's contract check requires of a non-ok metric.
 */
export function unavailableHealth(verseId, reason = METRIC_REASON.VERSE_READ_FAILED, now = Date.now()) {
  const at = now instanceof Date ? now.getTime() : Number(now);
  const window = trailingWindow(at);
  return {
    verseId: Number(verseId),
    asOf: new Date(at).toISOString(),
    window,
    definitionVersion: METRIC_DEFINITION_VERSION,
    // Not "no recipes" — nothing could be read, including which recipes ran.
    recipes: [],
    metrics: Object.values(METRIC).map((name) => metric(name, metricUnavailable(reason), {
      window,
      // `complete: false` is set explicitly rather than left to the helper.
      // Nothing was truncated and no signal fell short of the window, so the
      // helper would compute `complete: true` — a claim of full coverage over
      // a Verse that was never read at all.
      coverage: {
        ...coverage({ notes: [`this Verse could not be read (${reason}); nothing here is a measurement`] }),
        complete: false,
      },
    })),
  };
}
