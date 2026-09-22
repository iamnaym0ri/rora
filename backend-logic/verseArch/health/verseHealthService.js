/**
 * Verse health metrics (Track A / A2c, R5 + R6).
 *
 * PURE READ. Nothing here writes, and nothing here calls
 * `operationalTelemetryService.read()` or `refreshCurrentMetrics()`, both of
 * which insert events and upsert rollups — the reason the telemetry GET must
 * never be proxied.
 *
 * BOUNDED. Every query is windowed and limited, and a limit that was reached
 * is reported as truncation rather than silently capping the number. The
 * cohort is ten Verses; this deliberately builds no maintained aggregates and
 * no caches, because a wrong cache is worse than a slow read at this size.
 *
 * PER RECIPE INSTANCE. Events and publications carry the recipe they happened
 * under, so a window that spans a recipe migration is reported per generation
 * with real identifiers, never re-labelled with today's recipe.
 */
import { logger } from "../../shared/logger.js";
import { countOpenForVerse } from "../../moderationArch/feedback/feedbackService.js";
import { listRecipeInstancesForVerse } from "../services/recipeInstanceService.js";
import {
  METRIC, METRIC_REASON, RAW_EVENT_RETENTION_DAYS, breakdownOk, coverage, metric,
  metricNotApplicable, metricOk, metricUnavailable, publicationKindFor, shortRecipeKey,
  timestampOk, trailingWindow,
} from "./healthMetricContract.js";
import { calendarDay, readInstanceActions } from "./healthEventReader.js";
import { healthSignalModel } from "./healthSignalModel.js";

const PUBLICATION_PAGE_LIMIT = 2000;
const COHORT_PAGE_LIMIT = 5000;

/**
 * Who is excluded from "members observed active": the operator (this is not a
 * community member's activity) and the Verse's CURRENT owner (an owner's own
 * presence is reported separately, and folding it in makes a silent Verse look
 * inhabited).
 */
function excludedActors({ ownerUserId, operatorUserIds }) {
  const excluded = new Set();
  if (Number(ownerUserId) > 0) excluded.add(Number(ownerUserId));
  for (const id of operatorUserIds || []) if (Number(id) > 0) excluded.add(Number(id));
  return excluded;
}

export function makeVerseHealthService({
  signals = healthSignalModel,
  listInstances = listRecipeInstancesForVerse,
  readActions = readInstanceActions,
  now = () => Date.now(),
  log = logger,
} = {}) {
  /**
   * Qualified actions for one Verse over one window, read once per recipe
   * instance so the event-time recipe is preserved.
   */
  async function readWindowActions({ verseId, window }) {
    let instances = [];
    try {
      instances = (await listInstances(verseId)) || [];
    } catch (error) {
      return { ok: false, reason: METRIC_REASON.READ_FAILED, error };
    }
    if (!instances.length) {
      return { ok: false, reason: METRIC_REASON.RECIPE_UNKNOWN };
    }

    const perInstance = [];
    const actors = new Map();   // userId -> ISO timestamps, across generations
    let truncated = false;
    let storeMissing = false;

    for (const instance of instances) {
      const result = await readActions({ verseId, recipeInstanceId: instance.id, window });
      if (!result.ok) {
        if (result.storeMissing) { storeMissing = true; continue; }
        return { ok: false, reason: METRIC_REASON.READ_FAILED, error: result.error };
      }
      truncated = truncated || result.truncated;
      perInstance.push({
        recipeKey: shortRecipeKey(instance.recipe_key),
        recipeInstanceId: instance.id,
        instanceStatus: instance.status,
        actions: result.actions,
        actors: result.actors.size,
      });
      for (const [userId, times] of result.actionsByActor) {
        actors.set(userId, [...(actors.get(userId) || []), ...times]);
      }
    }

    if (storeMissing && !perInstance.length) {
      return { ok: false, reason: METRIC_REASON.BACKEND_MISSING };
    }
    return { ok: true, perInstance, actors, truncated, instances };
  }

  /**
   * Weekly active members. Distinct members with at least one qualified action
   * in the window, excluding the operator and the current owner.
   *
   * Counted ONCE over the whole window. Daily distinct counts are never summed:
   * a member active on three days is one member, not three.
   */
  function weeklyActiveMembers({ actions, window, ownerUserId, operatorUserIds }) {
    if (!actions.ok) {
      return metric(METRIC.WEEKLY_ACTIVE_MEMBERS, metricUnavailable(actions.reason), { window });
    }
    const excluded = excludedActors({ ownerUserId, operatorUserIds });
    let count = 0;
    for (const userId of actions.actors.keys()) if (!excluded.has(Number(userId))) count += 1;
    return metric(METRIC.WEEKLY_ACTIVE_MEMBERS, metricOk(count), {
      window,
      coverage: coverage({
        truncated: actions.truncated,
        routesObserved: actions.perInstance.length,
        notes: [
          "counts members the observer saw on recognised runtime routes; route coverage is partial",
          "a client refreshing in the background can make a member look present",
          `excludes the current owner and ${operatorUserIds?.length || 0} operator account(s)`,
        ],
      }),
      extra: { byInstance: actions.perInstance },
    });
  }

  /**
   * 7-day return. Of members whose first join is at least 7 days old, the
   * share with a qualified action on a CALENDAR DAY OTHER THAN their join day,
   * within 7 days of joining.
   *
   * An immature cohort is `not_applicable`, never zero: nobody has had the
   * chance to come back yet, which is not the same as nobody coming back.
   */
  async function sevenDayReturn({ verseId, window, ownerUserId, operatorUserIds }) {
    const at = now();
    const cohortEnd = new Date(at - 7 * 24 * 60 * 60 * 1000).toISOString();
    let cohort = [];
    try {
      cohort = await signals.listFirstJoins({ verseId, to: cohortEnd, limit: COHORT_PAGE_LIMIT });
    } catch (error) {
      if (signals.isSignalStoreMissing(error)) {
        return metric(METRIC.SEVEN_DAY_RETURN, metricUnavailable(METRIC_REASON.BACKEND_MISSING), { window });
      }
      log.warn({ err: error, verseId, where: "health.sevenDayReturn" }, "Cohort read failed");
      return metric(METRIC.SEVEN_DAY_RETURN, metricUnavailable(METRIC_REASON.READ_FAILED), { window });
    }

    const excluded = excludedActors({ ownerUserId, operatorUserIds });
    const members = cohort.filter((row) => !excluded.has(Number(row.user_id)));
    if (!members.length) {
      return metric(METRIC.SEVEN_DAY_RETURN, metricNotApplicable(METRIC_REASON.COHORT_IMMATURE), {
        window,
        coverage: coverage({ notes: ["no member has yet been in this Verse for a full 7 days"] }),
        extra: { cohortSize: 0 },
      });
    }

    // Each member's own first week, which is not the reporting window.
    let returned = 0;
    let unreadable = 0;
    for (const row of members) {
      const joinedAt = new Date(row.first_joined_at).getTime();
      const memberWindow = {
        startedAt: new Date(joinedAt).toISOString(),
        endedAt: new Date(joinedAt + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
      const actions = await readWindowActions({ verseId, window: memberWindow });
      if (!actions.ok) { unreadable += 1; continue; }
      const times = actions.actors.get(Number(row.user_id)) || [];
      const joinDay = calendarDay(row.first_joined_at);
      if (times.some((iso) => calendarDay(iso) && calendarDay(iso) !== joinDay)) returned += 1;
    }

    const measurable = members.length - unreadable;
    if (measurable <= 0) {
      return metric(METRIC.SEVEN_DAY_RETURN, metricUnavailable(METRIC_REASON.READ_FAILED), {
        window, extra: { cohortSize: members.length },
      });
    }
    return metric(METRIC.SEVEN_DAY_RETURN, metricOk(Math.round((returned / measurable) * 100) / 100), {
      window,
      coverage: coverage({
        truncated: cohort.length >= COHORT_PAGE_LIMIT,
        notes: [
          "share of members who acted on a day other than their join day, within 7 days of joining",
          ...(unreadable ? [`${unreadable} member window(s) could not be read and are excluded`] : []),
        ],
      }),
      extra: { cohortSize: measurable, returned },
    });
  }

  /**
   * Publications in the window, per recipe, never summed across kinds.
   * Scaffolding never appears here: it is not recorded as a publication.
   */
  async function publicationsPerWeek({ verseId, window, instances }) {
    let rows = [];
    let signalStartedAt = null;
    try {
      rows = await signals.listPublications({
        verseId, from: window.startedAt, to: window.endedAt, limit: PUBLICATION_PAGE_LIMIT,
      });
      signalStartedAt = await signals.firstPublicationRecordedAt({ verseId });
    } catch (error) {
      if (signals.isSignalStoreMissing(error)) {
        return metric(METRIC.PUBLICATIONS_PER_WEEK, metricUnavailable(METRIC_REASON.BACKEND_MISSING), { window });
      }
      log.warn({ err: error, verseId, where: "health.publications" }, "Publication read failed");
      return metric(METRIC.PUBLICATIONS_PER_WEEK, metricUnavailable(METRIC_REASON.READ_FAILED), { window });
    }

    const byKind = new Map();
    for (const row of rows) {
      const key = `${row.recipe_key}:${row.recipe_instance_id || "none"}:${row.content_kind}`;
      const entry = byKind.get(key) || {
        recipeKey: row.recipe_key,
        recipeInstanceId: row.recipe_instance_id || null,
        contentKind: row.content_kind,
        label: publicationKindFor(row.recipe_key)?.label || row.content_kind,
        count: 0,
      };
      entry.count += 1;
      byKind.set(key, entry);
    }

    // A recipe with no publications this week reports zero for ITS OWN kind —
    // a real observed zero — rather than being absent from the breakdown.
    for (const instance of instances || []) {
      const recipeKey = shortRecipeKey(instance.recipe_key);
      const kind = publicationKindFor(recipeKey);
      if (!kind) continue;
      const key = `${recipeKey}:${instance.id}:${kind.kind}`;
      if (!byKind.has(key)) {
        byKind.set(key, {
          recipeKey, recipeInstanceId: instance.id, contentKind: kind.kind, label: kind.label, count: 0,
        });
      }
    }

    const perRecipe = [...byKind.values()];
    return metric(METRIC.PUBLICATIONS_PER_WEEK, breakdownOk(perRecipe), {
      window,
      coverage: coverage({
        truncated: rows.length >= PUBLICATION_PAGE_LIMIT,
        signalStartedAt,
        windowStartedAt: window.startedAt,
        notes: [
          "never summed across recipes: a work and a message are different acts",
          ...(signalStartedAt ? [] : ["no publication has been recorded for this Verse yet"]),
        ],
      }),
      extra: { kinds: perRecipe.length },
    });
  }

  /** The most recent qualified action by the CURRENT owner. */
  async function ownerLastActive({ verseId, ownerUserId, window }) {
    const at = now();
    const floor = {
      startedAt: new Date(at - RAW_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
      endedAt: new Date(at).toISOString(),
    };
    const actions = await readWindowActions({ verseId, window: floor });
    if (!actions.ok) {
      return metric(METRIC.OWNER_LAST_ACTIVE, metricUnavailable(actions.reason), { window: floor });
    }
    const times = actions.actors.get(Number(ownerUserId)) || [];
    if (!times.length) {
      // Nothing within the floor is not "never": older evidence is deleted.
      return metric(METRIC.OWNER_LAST_ACTIVE, metricUnavailable(METRIC_REASON.BEYOND_RETENTION), {
        window: floor,
        coverage: coverage({
          truncated: actions.truncated,
          notes: [`no observed owner action in the last ${RAW_EVENT_RETENTION_DAYS} days; earlier events are deleted, so this is not "never"`],
        }),
      });
    }
    const latest = times.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
    return metric(METRIC.OWNER_LAST_ACTIVE, timestampOk(latest), {
      window: floor,
      coverage: coverage({ truncated: actions.truncated }),
    });
  }

  /** Verse-linked feedback still open or under review. */
  async function openRequests({ verseId, window, countOpenRequests }) {
    try {
      const count = await countOpenRequests(verseId);
      if (count === null || count === undefined) {
        return metric(METRIC.OPEN_REQUESTS, metricUnavailable(METRIC_REASON.READ_FAILED), { window });
      }
      return metric(METRIC.OPEN_REQUESTS, metricOk(count), {
        window: null, // a standing count, not a windowed one
        coverage: coverage({ notes: ["feedback linked to this Verse in open or under_review"] }),
      });
    } catch (error) {
      log.warn({ err: error, verseId, where: "health.openRequests" }, "Open request count failed");
      return metric(METRIC.OPEN_REQUESTS, metricUnavailable(METRIC_REASON.READ_FAILED), { window });
    }
  }

  /**
   * Every metric for one Verse. `asOf`, the window bounds and the definition
   * version travel with each one.
   */
  async function verseHealth({
    verseId, ownerUserId, operatorUserIds = [], countOpenRequests = countOpenForVerse,
  }) {
    const at = now();
    const window = trailingWindow(at);
    const actions = await readWindowActions({ verseId, window });
    const instances = actions.ok ? actions.instances : [];

    const [returnRate, publications, owner, requests] = await Promise.all([
      sevenDayReturn({ verseId, window, ownerUserId, operatorUserIds }),
      publicationsPerWeek({ verseId, window, instances }),
      ownerLastActive({ verseId, ownerUserId, window }),
      openRequests({ verseId, window, countOpenRequests }),
    ]);

    return {
      verseId: Number(verseId),
      asOf: new Date(at).toISOString(),
      window,
      definitionVersion: publications.definitionVersion,
      recipes: instances.map((instance) => ({
        recipeKey: shortRecipeKey(instance.recipe_key),
        recipeInstanceId: instance.id,
        status: instance.status,
      })),
      metrics: [
        weeklyActiveMembers({ actions, window, ownerUserId, operatorUserIds }),
        returnRate,
        publications,
        owner,
        requests,
      ],
    };
  }

  return { verseHealth, readWindowActions, weeklyActiveMembers, sevenDayReturn, publicationsPerWeek, ownerLastActive, openRequests };
}

export const verseHealthService = makeVerseHealthService();
