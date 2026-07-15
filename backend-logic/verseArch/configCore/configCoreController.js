// =====================================================================
// Variant Layer — Config Core — Controller (Phase 2)
// =====================================================================
//
// Thin HTTP boundary over configCoreService. Actor identity is taken from the
// authenticated server context (req.user.id / req.configCoreAuth), NEVER the
// body. Typed Config Core errors map to stable status + { code, message };
// unexpected errors are logged and return a generic 500 that leaks nothing.

import { logger } from "../../shared/logger.js";
import { configCoreService as defaultService } from "./configCoreService.js";
import { ConfigCoreError } from "./configCoreErrors.js";
import { phase3MaintenanceActive, PHASE3_MAINTENANCE_RESPONSE } from "./rolloutFlags.js";

// Phase 3 RECOVERY containment: the generic owner mutation/rollback routes also
// pause during the projection-repair window. Returns true when it responded.
function sendMaintenanceIfActive(res) {
  if (!phase3MaintenanceActive()) return false;
  res.status(503).json({ ...PHASE3_MAINTENANCE_RESPONSE });
  return true;
}

// Test seam: swap the service (with an injected fake model) without touching
// the production singleton or live Supabase.
let activeService = defaultService;
export function __setConfigCoreServiceForTests(svc) {
  activeService = svc || defaultService;
}

function coerceVerseId(req, res) {
  const raw = req.params && req.params.id;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    res.status(400).json({ code: "invalid_config", message: "Invalid verse id." });
    return null;
  }
  return n;
}

function handleError(res, err, where, req) {
  if (err instanceof ConfigCoreError) {
    return res.status(err.httpStatus).json(err.toPublic());
  }
  logger.error({ err, where, verseId: req?.params?.id }, "Config Core unexpected error");
  return res.status(500).json({ code: "internal_error", message: "Unexpected error." });
}

export async function mutate(req, res) {
  if (sendMaintenanceIfActive(res)) return undefined;
  const verseId = coerceVerseId(req, res);
  if (verseId == null) return undefined;
  const actorUserId = req.user.id;
  const body = req.body || {};
  try {
    const result = await activeService.applyMutation({
      verseId,
      actorUserId,
      expectedRevision: Number(body.expectedRevision),
      mutationClass: body.mutationClass,
      sideEffectClass: body.sideEffectClass || "none",
      patch: body.patch || {},
      afterConfig: body.afterConfig,
      touchedPaths: body.touchedPaths || [],
      idempotencyKey: body.idempotencyKey || null,
      rollbackOf: body.rollbackOf ?? null,
      events: body.events || [],
    });
    return res.json(result);
  } catch (err) {
    return handleError(res, err, "configCore.mutate", req);
  }
}

export async function rollback(req, res) {
  if (sendMaintenanceIfActive(res)) return undefined;
  const verseId = coerceVerseId(req, res);
  if (verseId == null) return undefined;
  const actorUserId = req.user.id;
  const body = req.body || {};
  try {
    const result = await activeService.applyRollback({
      verseId,
      actorUserId,
      expectedRevision: Number(body.expectedRevision),
      targetRevision: Number(body.targetRevision),
      sideEffectClass: body.sideEffectClass || "none",
      idempotencyKey: body.idempotencyKey || null,
      events: body.events || [],
    });
    return res.json(result);
  } catch (err) {
    return handleError(res, err, "configCore.rollback", req);
  }
}
