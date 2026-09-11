/**
 * Execution Intent Service — action-bound execution authorization.
 *
 * Session-level step-up (privilegeAuthService.issueStepUpToken) proves the
 * actor just re-authenticated. That is necessary but not sufficient for a
 * high-blast action: a step-up token is action-agnostic and could be paired
 * with any privileged mutation on the same session before it expires.
 *
 * An execution intent is a one-time ticket bound to:
 *   - a specific action key
 *   - optionally a specific target (e.g., the session being revoked)
 *   - the exact scope the operator reviewed (canonical JSON hashed)
 *   - optionally a preview fingerprint that links preview → execute
 *   - the issuing actor
 *   - the issuing session
 *   - an expiry
 *
 * The plaintext token is returned once to the client and never stored; only
 * a sha256 hash is persisted. Consume is single-use, timing-safe, and
 * produces a structured denial with a specific reason code on any mismatch.
 *
 * Intents sit *above* step-up. The typical high-blast flow is:
 *
 *   1. client POST /auth/step-up  → step-up token (session-bound, 5 min)
 *   2. client POST /.../preview   → preview payload + previewFingerprint
 *   3. client POST /.../intent    → intent token (action-bound, single-use)
 *      (the intent issue route requires a valid step-up token)
 *   4. client POST /.../execute   → consumes the intent token
 *
 * This batch adds the service and plumbs it into representative flows;
 * Codex will fan the pattern out to the rest of the high-blast catalog.
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import * as auditService from "./privilegeAuditService.js";

const INTENT_TTL_MS_DEFAULT = 5 * 60 * 1000;

// ─── Canonical scope hashing ────────────────────────────────────────
//
// Two different operators reviewing "the same" scope must produce the same
// hash. JSON.stringify is order-dependent, so we sort keys recursively and
// normalize a few common quirks: undefined → omitted, null stays, array
// order preserved (semantic), Number.NaN rejected so a malformed scope can
// never match a well-formed one.

export function canonicalizeScope(value) {
  if (value === undefined) return null;
  if (value === null) return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw Object.assign(new Error("Scope contains non-finite number"), {
        status: 400,
        code: "intent_scope_invalid",
      });
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(canonicalizeScope);
  if (typeof value === "object") {
    const out = {};
    const keys = Object.keys(value).sort();
    for (const key of keys) {
      const v = canonicalizeScope(value[key]);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  return value;
}

export function hashScope(scope) {
  const canonical = canonicalizeScope(scope ?? {});
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export function hashPreviewFingerprint(previewPayload) {
  if (previewPayload === undefined || previewPayload === null) return null;
  const canonical = canonicalizeScope(previewPayload);
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

function hashIntentToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function structuredDeny(code, message, details = {}) {
  return Object.assign(new Error(message), { status: 403, code, details });
}

function idsEqual(left, right) {
  return left != null && right != null && String(left) === String(right);
}

// ─── Issue ───────────────────────────────────────────────────────────

/**
 * Issue a new execution intent. Returns the plaintext token and expiry.
 *
 * @param {Object} args
 * @param {Object} args.actor             - req.privilegedActor
 * @param {Object} args.session           - req.privilegedSession
 * @param {string} args.action            - action key (must match consume)
 * @param {string|null} args.targetType   - optional target type
 * @param {string|null} args.targetId     - optional target id (string-coerced)
 * @param {Object} args.scope             - params/scope to bind
 * @param {*}      args.previewPayload    - optional preview to fingerprint
 * @param {number} args.ttlMs             - optional TTL override
 */
export async function issueIntent({
  actor,
  session,
  action,
  targetType = null,
  targetId = null,
  scope = {},
  previewPayload = undefined,
  ttlMs = INTENT_TTL_MS_DEFAULT,
  ipAddress = null,
}) {
  if (!actor?.id || !session?.id) {
    throw Object.assign(new Error("Intent issue requires actor and session"), {
      status: 500,
    });
  }
  if (!action || typeof action !== "string") {
    throw Object.assign(new Error("Intent issue requires an action"), {
      status: 400,
      code: "intent_action_required",
    });
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const intent_token_hash = hashIntentToken(token);
  const scope_hash = hashScope(scope);
  const preview_fingerprint = hashPreviewFingerprint(previewPayload);
  const expires_at = new Date(Date.now() + Math.max(30_000, ttlMs)).toISOString();

  const { data: row, error } = await supabase
    .from("privileged_execution_intents")
    .insert({
      intent_token_hash,
      action_key: action,
      target_type: targetType,
      target_id: targetId != null ? String(targetId) : null,
      scope_hash,
      preview_fingerprint,
      issued_by_account_id: actor.id,
      issued_by_session_id: session.id,
      expires_at,
    })
    .select("id, expires_at")
    .single();

  if (error) throw error;

  auditService.recordAuditEvent({
    actorAccountId: actor.id,
    actorTier: actor.tier,
    actionType: "execution_intent_issued",
    targetType: targetType || null,
    targetId: targetId != null ? String(targetId) : null,
    payload: {
      intentId: row.id,
      action,
      scopeHash: scope_hash,
      previewFingerprint: preview_fingerprint,
    },
    ipAddress,
    sessionId: session.id,
  }).catch((err) => logger.error({ err, context: "executionIntent" }, "Audit event write failed"));

  return { token, intentId: row.id, expiresAt: new Date(row.expires_at).getTime() };
}

// ─── Consume ─────────────────────────────────────────────────────────

/**
 * Consume an execution intent. Throws structuredDeny on any mismatch.
 * Returns { intentId, previewFingerprint } on success.
 *
 * Each rejection writes an audit event with the specific denial code so
 * operators can tell replay from wrong-action from scope mismatch.
 */
export async function consumeIntent({
  plaintextToken,
  actor,
  session,
  action,
  targetType = null,
  targetId = null,
  scope = {},
  previewPayload = undefined,
  ipAddress = null,
}) {
  const logDeny = (code, details = {}) => {
    auditService.recordAuditEvent({
      actorAccountId: actor?.id || null,
      actorTier: actor?.tier || null,
      actionType: "execution_intent_denied",
      payload: { code, action, ...details },
      ipAddress,
      sessionId: session?.id || null,
    }).catch((err) => logger.error({ err, context: "executionIntent" }, "Audit event write failed"));
  };

  if (!plaintextToken) {
    logDeny("intent_missing");
    throw structuredDeny("intent_missing", "Execution intent required");
  }

  const candidate = hashIntentToken(plaintextToken);

  const { data: row, error } = await supabase
    .from("privileged_execution_intents")
    .select("*")
    .eq("intent_token_hash", candidate)
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    logDeny("intent_not_found");
    throw structuredDeny("intent_not_found", "Execution intent not recognized");
  }

  // Timing-safe compare on the stored hash. Hash equality is implied by the
  // lookup, but the explicit compare closes a theoretical DB-side ambiguity.
  const storedBuf = Buffer.from(row.intent_token_hash);
  const candidateBuf = Buffer.from(candidate);
  if (
    storedBuf.length !== candidateBuf.length ||
    !crypto.timingSafeEqual(storedBuf, candidateBuf)
  ) {
    logDeny("intent_hash_mismatch");
    throw structuredDeny("intent_hash_mismatch", "Execution intent failed verification");
  }

  if (row.consumed_at) {
    logDeny("intent_already_consumed", { intentId: row.id });
    throw structuredDeny("intent_already_consumed", "Execution intent has already been used");
  }

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    logDeny("intent_expired", { intentId: row.id });
    throw structuredDeny("intent_expired", "Execution intent has expired");
  }

  if (row.action_key !== action) {
    logDeny("intent_action_mismatch", { intentId: row.id, expected: row.action_key });
    throw structuredDeny("intent_action_mismatch", "Execution intent is not valid for this action");
  }

  if (!actor?.id || !idsEqual(row.issued_by_account_id, actor.id)) {
    logDeny("intent_actor_mismatch", { intentId: row.id });
    throw structuredDeny("intent_actor_mismatch", "Execution intent was not issued to this actor");
  }

  if (!session?.id || !idsEqual(row.issued_by_session_id, session.id)) {
    logDeny("intent_session_mismatch", { intentId: row.id });
    throw structuredDeny("intent_session_mismatch", "Execution intent was not issued for this session");
  }

  const targetIdStr = targetId != null ? String(targetId) : null;
  if ((row.target_type || null) !== (targetType || null) || (row.target_id || null) !== targetIdStr) {
    logDeny("intent_target_mismatch", {
      intentId: row.id,
      expectedType: row.target_type,
      expectedId: row.target_id,
    });
    throw structuredDeny("intent_target_mismatch", "Execution intent target does not match");
  }

  const candidateScopeHash = hashScope(scope);
  if (row.scope_hash !== candidateScopeHash) {
    logDeny("intent_scope_mismatch", { intentId: row.id });
    throw structuredDeny("intent_scope_mismatch", "Execution intent scope does not match");
  }

  const candidatePreview = hashPreviewFingerprint(previewPayload);
  // Preview fingerprint binding is only enforced when both sides supplied one.
  // An intent issued without a preview (no previewPayload at issue time) does
  // not require the executor to supply one. When the intent has a fingerprint,
  // the executor MUST supply a matching one.
  if (row.preview_fingerprint && row.preview_fingerprint !== candidatePreview) {
    logDeny("intent_preview_mismatch", { intentId: row.id });
    throw structuredDeny("intent_preview_mismatch", "Execution intent preview fingerprint mismatch");
  }

  // Claim the row with a conditional update so a concurrent consume cannot
  // double-spend the intent. The `is('consumed_at', null)` guard is the
  // single-use primitive.
  const nowIso = new Date().toISOString();
  const { data: claimed, error: claimErr } = await supabase
    .from("privileged_execution_intents")
    .update({ consumed_at: nowIso })
    .eq("id", row.id)
    .is("consumed_at", null)
    .select("id")
    .maybeSingle();

  if (claimErr) throw claimErr;
  if (!claimed) {
    // Another request won the race.
    logDeny("intent_already_consumed", { intentId: row.id });
    throw structuredDeny("intent_already_consumed", "Execution intent has already been used");
  }

  return {
    intentId: row.id,
    previewFingerprint: row.preview_fingerprint,
    scopeHash: row.scope_hash,
  };
}

/**
 * Link a consumed intent to the ops-run ledger row it authorized. Called by
 * opsRunLedgerService.startRun after consumeIntent succeeds.
 */
export async function attachIntentToRun(intentId, runId) {
  if (!intentId || !runId) return;
  const { error } = await supabase
    .from("privileged_execution_intents")
    .update({ consumed_by_run_id: runId })
    .eq("id", intentId);
  if (error) {
    logger.warn({ err: error, intentId, runId, context: "executionIntent" }, "Failed to link intent to run");
  }
}
