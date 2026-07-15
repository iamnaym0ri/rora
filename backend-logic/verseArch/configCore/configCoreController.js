// =====================================================================
// Variant Layer — Config Core — Controller (Phase 3, Gate J §15)
// =====================================================================
//
// Thin HTTP boundary over configCoreService. Actor identity is taken from the
// authenticated server context (req.user.id / req.configCoreAuth), NEVER the
// body. Typed Config Core errors map to stable status + { code, message };
// unexpected errors are logged and return a generic 500 that leaks nothing.
//
// Gate J (§15) SAFE owner routes: the mutation route accepts ONLY a structured
// `operations` list + expectedRevision + a stable client idempotency UUID + an
// optional dry-run. A trusted full `afterConfig` / builderSurface /
// builder_config / compiled payload / hash / resolver output / mutation class /
// impact is REFUSED at the route envelope (full_document_injection). The SERVER
// derives the complete next config, class, impact, effective state, hashes,
// compiled projection, and payload version. The rollback route follows D-024 and
// the controller emits invalidation AFTER a successful commit.

import { logger } from "../../shared/logger.js";
import { configCoreService as defaultService } from "./configCoreService.js";
import { ConfigCoreError } from "./configCoreErrors.js";
import { phase3MaintenanceActive, PHASE3_MAINTENANCE_RESPONSE, getRolloutFlags } from "./rolloutFlags.js";
import { broadcastVerseConfigInvalidation } from "./invalidationBroadcast.js";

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

// Gate J: trusted authority/document/projection/hash/class fields the owner
// routes must NEVER accept from the client (server-derived only). Presence of
// ANY of these at the route envelope is a full-document-injection attempt.
const MUTATE_FORBIDDEN_FIELDS = Object.freeze([
  "afterConfig", "builderSurface", "builder_config", "config",
  "patch", "compiledPayload", "compiled_payload",
  "configHash", "config_hash", "effectiveHash", "effective_hash",
  "mutationClass", "sideEffectClass", "impact", "touchedPaths",
  "resolverOutput", "resolved", "resolvedEffective",
  "payloadVersion", "payload_version", "rollbackOf", "events",
]);
const ROLLBACK_FORBIDDEN_FIELDS = Object.freeze([
  "afterConfig", "builderSurface", "builder_config", "config",
  "compiledPayload", "compiled_payload",
  "configHash", "config_hash", "effectiveHash", "effective_hash",
  "mutationClass", "sideEffectClass", "impact", "touchedPaths",
  "resolverOutput", "resolved", "resolvedEffective",
  "payloadVersion", "payload_version", "operations", "events",
]);

// RFC-4122 UUID (any version). The client idempotency key must be a stable UUID
// so a retry of the same user action reuses it (D-011 / §15).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function coerceVerseId(req, res) {
  const raw = req.params && req.params.id;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    res.status(400).json({ code: "invalid_config", message: "Invalid verse id." });
    return null;
  }
  return n;
}

// Reject a trusted full-document / authority field at the route envelope.
// Returns true (and responds) when injection was detected.
function rejectFullDocumentInjection(res, body, forbidden) {
  const injectedFields = forbidden.filter((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (injectedFields.length > 0) {
    const err = new ConfigCoreError("full_document_injection", undefined, { detail: { injectedFields } });
    res.status(err.httpStatus).json(err.toPublic());
    return true;
  }
  return false;
}

function handleError(res, err, where, req) {
  if (err instanceof ConfigCoreError) {
    return res.status(err.httpStatus).json(err.toPublic());
  }
  logger.error({ err, where, verseId: req?.params?.id }, "Config Core unexpected error");
  return res.status(500).json({ code: "internal_error", message: "Unexpected error." });
}

// Best-effort config-invalidation AFTER a successful commit (§15/§16). Gated by
// the Realtime flag; never throws into the response path; never on a dry-run.
function emitInvalidationAfterCommit(verseId, result) {
  if (!result || result.dryRun === true) return;
  if (!getRolloutFlags().realtimeInvalidationEnabled) return;
  broadcastVerseConfigInvalidation({
    verseId,
    configRevision: result.revision,
    effectiveHash: result.effectiveHash,
    eventType: "config.applied",
  }).catch(() => {});
}

export async function mutate(req, res) {
  if (sendMaintenanceIfActive(res)) return undefined;
  const verseId = coerceVerseId(req, res);
  if (verseId == null) return undefined;
  const actorUserId = req.user.id; // authenticated server context — never the body
  const body = req.body || {};

  // (a) refuse any trusted full-document / authority field at the envelope.
  if (rejectFullDocumentInjection(res, body, MUTATE_FORBIDDEN_FIELDS)) return undefined;

  const dryRun = body.dryRun === true;
  const rawKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  // (b) a stable client idempotency UUID is REQUIRED to apply (a retry of the
  //     same user action reuses it). A dry-run writes nothing, so it is optional;
  //     if supplied it must still be a valid UUID.
  if (!dryRun && (!rawKey || !UUID_RE.test(rawKey))) {
    const err = new ConfigCoreError("invalid_idempotency_key");
    return res.status(err.httpStatus).json(err.toPublic());
  }
  if (rawKey && !UUID_RE.test(rawKey)) {
    const err = new ConfigCoreError("invalid_idempotency_key");
    return res.status(err.httpStatus).json(err.toPublic());
  }

  try {
    const result = await activeService.applyStructuredOwnerMutation({
      verseId,
      actorUserId,
      expectedRevision: Number(body.expectedRevision),
      operations: body.operations,
      idempotencyKey: rawKey || null,
      dryRun,
    });
    emitInvalidationAfterCommit(verseId, result);
    return res.json(result);
  } catch (err) {
    return handleError(res, err, "configCore.mutate", req);
  }
}

// Gate K (§16) — the owner-only client-invalidation capability. Read-only; the
// route guard (requireCapability) already enforced owner-only, and the service
// re-checks the owner. Returns the opaque channel token + current config revision
// + protocol version, or a fail-closed 503 when invalidation is enabled without a
// securely configured secret. Never leaks config / numeric id / owner / secret.
export async function invalidationCapability(req, res) {
  const verseId = coerceVerseId(req, res);
  if (verseId == null) return undefined;
  const actorUserId = req.user.id; // authenticated server context — never the body
  try {
    const capability = await activeService.getInvalidationCapability({ verseId, actorUserId });
    return res.json(capability);
  } catch (err) {
    return handleError(res, err, "configCore.invalidationCapability", req);
  }
}

export async function rollback(req, res) {
  if (sendMaintenanceIfActive(res)) return undefined;
  const verseId = coerceVerseId(req, res);
  if (verseId == null) return undefined;
  const actorUserId = req.user.id; // authenticated server context — never the body
  const body = req.body || {};

  if (rejectFullDocumentInjection(res, body, ROLLBACK_FORBIDDEN_FIELDS)) return undefined;

  const rawKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!rawKey || !UUID_RE.test(rawKey)) {
    const err = new ConfigCoreError("invalid_idempotency_key");
    return res.status(err.httpStatus).json(err.toPublic());
  }

  try {
    // D-024: the service loads the target intent, revalidates/resolves/compiles
    // under CURRENT rules, and commits a fresh rollback revision atomically. The
    // client supplies only expected + target revisions + the idempotency UUID;
    // effective hash / compiled payload / resolver output / impact are ALL
    // server-derived. The controller emits invalidation AFTER the commit.
    const result = await activeService.applyRollback({
      verseId,
      actorUserId,
      expectedRevision: Number(body.expectedRevision),
      targetRevision: Number(body.targetRevision),
      idempotencyKey: rawKey,
      events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }],
    });
    emitInvalidationAfterCommit(verseId, result);
    return res.json(result);
  } catch (err) {
    return handleError(res, err, "configCore.rollback", req);
  }
}
