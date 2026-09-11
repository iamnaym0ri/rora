import { logger } from "../../shared/logger.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { operationalTelemetryService } from "./operationalTelemetryService.js";
import {
  OPERATIONAL_EVENT_NAME,
  OPERATIONAL_TARGET_TYPE,
  dimensionForHealthSignal,
  getDeclaredHealthSignal,
  isRecipeHealthPath,
  isRecipeRuntimePath,
  normalizeCoordinate,
} from "./operationalTelemetryVocabulary.js";

// ─── PHASE 5c — THE COORDINATE IS STAMPED, NEVER GUESSED ────────────────────
//
// This observer sees a path, a method and a status code. It could read a channel
// out of the request body — and it must not, because the Channel Hub send
// handler returns `routing.requestedChannelKey` and `routing.resolvedChannelKey`
// as SEPARATE FIELDS precisely because they can differ. A message asked for
// #general and routed elsewhere would be counted against #general forever.
//
// This is 5b's finding one layer up: a response observer never sees the row that
// was written. So the ROUTE, which resolved the target and knows the answer,
// stamps it after resolution, and the observer reads what it was told.
//
// The observer stays the single choke point and stays recipe-neutral: it knows
// `kind` and `key`, and only the recipe's own route knows the word "channel".

const COORDINATE_SLOT = "operationalCoordinate";

/**
 * Declare the coordinate a request's write landed on.
 *
 * Call AFTER the target is resolved, not from the request body. Safe on any
 * object, never throws, and a request that never calls it emits exactly what it
 * emitted before this phase.
 */
export function stampOperationalCoordinate(req, coordinate) {
  if (!req || typeof req !== "object") return;
  const normalized = normalizeCoordinate(coordinate);
  // The unsliced coordinate is what an unstamped request already means, so
  // storing it would only create a second way to say nothing.
  if (normalized.coordinateKind === "verse") return;
  try {
    req[COORDINATE_SLOT] = normalized;
  } catch {
    /* a frozen or proxied request is not a reason to fail an observation */
  }
}

/** The stamped coordinate, gated by what the ACTIVE recipe declared for this signal. */
function stampedCoordinate(req, recipeKey, signalKey) {
  const stamped = req?.[COORDINATE_SLOT];
  if (!stamped) return null;
  const dimension = dimensionForHealthSignal(recipeKey, signalKey);
  if (!dimension || dimension.key !== stamped.coordinateKind) return null;
  return {
    coordinate_kind: stamped.coordinateKind,
    coordinate_key: stamped.coordinateKey,
  };
}

const snapshotTimers = new Map();

function pathname(req) {
  try {
    return new URL(req.originalUrl || req.url || "", "http://rora.local").pathname;
  } catch {
    return String(req.path || "");
  }
}

function positiveNumber(...values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) return number;
  }
  return null;
}

function resolveVerseId(req, path) {
  const match = String(path || "").match(/\/verses\/(\d+)(?:\/|$)/);
  return positiveNumber(
    req.verseCtx?.verseId,
    req.params?.id,
    req.params?.verseId,
    req.query?.verseId,
    req.body?.verseId,
    req.body?.meta?.verseId,
    match?.[1],
  );
}

function correlationId(req) {
  const value = req.headers?.["x-request-id"] || req.headers?.["x-correlation-id"];
  return value ? String(value).slice(0, 160) : null;
}

function requestOutcome(status) {
  if (status >= 500) return "degraded";
  if (status >= 200 && status < 400) return "succeeded";
  return "observed";
}

function healthObservation(method, status) {
  const read = method === "GET" || method === "HEAD";
  if (status >= 200 && status < 400) return { kind: read ? "read" : "write", outcome: "succeeded" };
  if (status >= 500) return { kind: read ? "read" : "write", outcome: read ? "degraded" : "failed" };
  return null;
}

function scheduleSnapshot(scope) {
  const key = `${scope.verseId}:${scope.recipeInstanceId}`;
  if (snapshotTimers.has(key)) return;
  const timer = setTimeout(() => {
    snapshotTimers.delete(key);
    void operationalTelemetryService.refreshCurrentMetrics(scope).catch((error) => {
      logger.error({ err: error, verseId: scope.verseId }, "Detached operational snapshot failed");
    });
  }, 5000);
  timer.unref?.();
  snapshotTimers.set(key, timer);
}

export async function observeCompletedVerseRequest({ req, statusCode, durationMs }) {
  const path = pathname(req);
  if (path.includes("/operational-telemetry")) return { observed: false, reason: "telemetry_route" };
  const verseId = resolveVerseId(req, path);
  const actorUserId = positiveNumber(req.user?.id, req.session?.user?.id);
  if (!verseId || !actorUserId) return { observed: false, reason: "no_authenticated_verse_scope" };

  let instance;
  try {
    instance = await getActiveRecipeInstanceForVerse(verseId);
  } catch (error) {
    logger.warn({ err: error, verseId }, "Operational request observation could not resolve recipe instance");
    return { observed: false, reason: "recipe_scope_unavailable" };
  }
  if (!instance?.id || !instance?.recipe_key || !isRecipeRuntimePath(instance.recipe_key, path)) {
    return { observed: false, reason: "not_recipe_runtime" };
  }

  const scope = { verseId, recipeKey: instance.recipe_key, recipeInstanceId: instance.id };
  const common = {
    ...scope,
    actorUserId,
    actorSubaccountId: positiveNumber(req.verseCtx?.subaccount?.id, req.verseCtx?.subaccount?.subaccount_id),
    correlationId: correlationId(req),
    durationMs,
    metadata: { method: String(req.method || "").toUpperCase(), status: Number(statusCode) },
  };
  const emissions = [operationalTelemetryService.emit({
    ...common,
    eventName: OPERATIONAL_EVENT_NAME.ACTIVITY_REQUEST,
    targetType: OPERATIONAL_TARGET_TYPE.VERSE,
    targetKey: "verse",
    outcome: requestOutcome(statusCode),
  })];

  const health = healthObservation(String(req.method || "").toUpperCase(), statusCode);
  if (health) {
    const signal = getDeclaredHealthSignal(scope.recipeKey, health.kind);
    if (signal && isRecipeHealthPath(scope.recipeKey, health.kind, path)) {
      const coordinate = stampedCoordinate(req, scope.recipeKey, signal.key);
      emissions.push(operationalTelemetryService.emit({
        ...common,
        metadata: { ...common.metadata, ...(coordinate || {}) },
        eventName: health.kind === "read" ? OPERATIONAL_EVENT_NAME.HEALTH_READ : OPERATIONAL_EVENT_NAME.HEALTH_WRITE,
        targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
        targetKey: signal.key,
        outcome: health.outcome,
      }));
    }
  }

  const dependencySignal = getDeclaredHealthSignal(scope.recipeKey, "dependency");
  if (dependencySignal
      && isRecipeHealthPath(scope.recipeKey, "dependency", path)
      && ([502, 503, 504].includes(statusCode) || (statusCode >= 200 && statusCode < 400))) {
    emissions.push(operationalTelemetryService.emit({
      ...common,
      eventName: OPERATIONAL_EVENT_NAME.HEALTH_DEPENDENCY,
      targetType: OPERATIONAL_TARGET_TYPE.HEALTH_SIGNAL,
      targetKey: dependencySignal.key,
      outcome: [502, 503, 504].includes(statusCode) ? "unavailable" : "available",
    }));
  }

  await Promise.all(emissions);
  const mutating = !["GET", "HEAD", "OPTIONS"].includes(String(req.method || "").toUpperCase());
  if (mutating && statusCode >= 200 && statusCode < 400) scheduleSnapshot(scope);
  return { observed: true };
}

export function observeOperationalTelemetry(req, res, next) {
  const startedAt = Date.now();
  res.once("finish", () => {
    void observeCompletedVerseRequest({
      req,
      statusCode: Number(res.statusCode || 0),
      durationMs: Math.max(0, Date.now() - startedAt),
    }).catch((error) => {
      logger.error({ err: error, where: "operationalTelemetryObserver" },
        "Operational response observation failed safely");
    });
  });
  next();
}
