/**
 * Reading qualified actions out of operational telemetry (Track A / A2c, R5/R6).
 *
 * PURE READ. This module never calls `operationalTelemetryService.read()` or
 * `refreshCurrentMetrics()`: both WRITE — they insert snapshot events, upsert
 * rollups and can trigger a retention delete — which is exactly why
 * `GET /verses/:id/operational-telemetry` must never be proxied. Only the
 * model's paginated reads are used here.
 *
 * WHAT COUNTS AS A QUALIFIED ACTION
 *   event_name = 'activity.request'   (a runtime request the observer recognised)
 *   outcome    = 'succeeded'          (2xx/3xx only — 4xx is 'observed', 5xx 'degraded')
 *   actor_user_id is not null         (authenticated; the observer requires it anyway)
 *   method not in (HEAD, OPTIONS)     (transport chatter, never a person acting)
 *
 * GET is deliberately KEPT. Reading a Verse is what most members do, and a
 * definition that only counted writes would report a healthy reading community
 * as dead. The cost is that a client refreshing in the background can make a
 * member look present; that is disclosed in coverage rather than hidden.
 *
 * PER INSTANCE, NOT PER VERSE. Events carry the recipe key and instance they
 * were emitted under, and the model read pins one instance, so a window that
 * spans a recipe migration is read once per generation and reported per
 * generation. Nothing is re-labelled with today's recipe.
 */
import {
  isOperationalStoreMissing, listOperationalEvents,
} from "../operationalTelemetry/operationalTelemetryModel.js";
import { OPERATIONAL_EVENT_NAME } from "../operationalTelemetry/operationalTelemetryVocabulary.js";

export const QUALIFIED_EVENT_NAME = OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST;
export const QUALIFIED_OUTCOME = "succeeded";
/** Transport chatter: never a person doing something in a community. */
export const EXCLUDED_METHODS = Object.freeze(["HEAD", "OPTIONS"]);

/** A single event row reduced to the only three facts the metrics need. */
function reduceEvent(row) {
  const actorUserId = row?.actor_user_id == null ? null : Number(row.actor_user_id);
  return {
    actorUserId,
    at: row?.created_at || null,
    method: String(row?.metadata?.method || "").toUpperCase() || null,
  };
}

export function isQualified(row) {
  if (!row) return false;
  if (row.event_name !== QUALIFIED_EVENT_NAME) return false;
  if (row.outcome !== QUALIFIED_OUTCOME) return false;
  if (row.actor_user_id == null) return false;
  const method = String(row?.metadata?.method || "").toUpperCase();
  return !EXCLUDED_METHODS.includes(method);
}

/**
 * Qualified actions for ONE recipe instance over one window.
 *
 * Returns `{ ok, actions, actors, lastActionByActor, truncated }` where
 * `actors` is a Set of user ids and `lastActionByActor` maps a user id to the
 * ISO timestamps of their qualified actions (kept as a list because the
 * 7-day-return rule needs the calendar days, not just a count).
 *
 * `{ ok: false, storeMissing: true }` when the telemetry store is not
 * deployed — a missing store is `unavailable`, never zero.
 */
export async function readInstanceActions({
  verseId,
  recipeInstanceId,
  window,
  deps = { listOperationalEvents },
  maxRows = 50000,
}) {
  let result;
  try {
    result = await deps.listOperationalEvents({
      verseId,
      recipeInstanceId,
      eventName: QUALIFIED_EVENT_NAME,
      from: window.startedAt,
      to: window.endedAt,
      maxRows,
    });
  } catch (error) {
    if (isOperationalStoreMissing(error)) return { ok: false, storeMissing: true };
    return { ok: false, error };
  }
  if (!result?.ok) {
    const error = result?.error;
    if (isOperationalStoreMissing(error)) return { ok: false, storeMissing: true };
    return { ok: false, error: error || new Error("operational event read failed") };
  }

  const actors = new Set();
  const actionsByActor = new Map();
  let actions = 0;
  for (const row of result.events || []) {
    if (!isQualified(row)) continue;
    const event = reduceEvent(row);
    actions += 1;
    actors.add(event.actorUserId);
    const list = actionsByActor.get(event.actorUserId) || [];
    list.push(event.at);
    actionsByActor.set(event.actorUserId, list);
  }

  return {
    ok: true,
    actions,
    actors,
    actionsByActor,
    // The model stops at `maxRows`. A truncated read can only UNDERCOUNT, so
    // the caller discloses it rather than publishing a confident number.
    truncated: result.truncated === true,
  };
}

/** The UTC calendar day of an instant, for the return-within-7-days rule. */
export function calendarDay(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}
