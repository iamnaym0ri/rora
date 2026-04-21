/**
 * Ops Run Ledger Service — persistent lifecycle record for privileged runs.
 *
 * Audit events are one-shot: "this action happened at time T". A run is a
 * lifecycle: started, executing, completed-with-summary or failed-with-error.
 * This service owns the lifecycle persistence so privileged commands can
 * surface history, debug incidents, and be reasoned about by an on-call
 * operator without scraping logs.
 *
 * Typical execute flow:
 *
 *   const run = await startRun({ commandKey, actor, session, scope, ... })
 *   try {
 *     const result = await doTheThing(scope)
 *     await completeRun(run.id, result)
 *     return result
 *   } catch (err) {
 *     await failRun(run.id, err)
 *     throw err
 *   }
 *
 * Runs are never mutated after `completeRun` or `failRun`. They form an
 * append-only history.
 */

import crypto from "crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { hashScope, hashPreviewFingerprint, attachIntentToRun } from "./executionIntentService.js";

// ─── Correlation id ─────────────────────────────────────────────────
//
// Cheap idempotency key: sha256 of (commandKey + actorId + scopeHash +
// minute-bucket). Two requests from the same actor for the same command
// with the same scope in the same minute produce the same correlation id,
// so a duplicate history row is easy to spot even when the upstream didn't
// use an intent (e.g., dry-run preview).

function correlationIdFor({ commandKey, actorId, scopeHash }) {
  const bucket = Math.floor(Date.now() / 60_000);
  return crypto
    .createHash("sha256")
    .update(`${commandKey}|${actorId}|${scopeHash}|${bucket}`)
    .digest("hex")
    .slice(0, 32);
}

// ─── Start ───────────────────────────────────────────────────────────

/**
 * Record the start of a privileged run. Returns { id, correlationId, startedAt }.
 *
 * @param {Object} args
 * @param {string} args.commandKey         - stable action/command identifier
 * @param {Object} args.actor              - req.privilegedActor
 * @param {Object} args.session            - req.privilegedSession
 * @param {Object} args.scope              - parameter/scope snapshot
 * @param {boolean} args.dryRun            - is this a dry-run
 * @param {number|null} args.intentId      - execution intent id, if any
 * @param {*}      args.previewPayload     - preview payload (will be fingerprinted)
 * @param {string|null} args.ipAddress
 */
export async function startRun({
  commandKey,
  actor,
  session,
  scope = {},
  dryRun = false,
  intentId = null,
  previewPayload = undefined,
  ipAddress = null,
}) {
  if (!commandKey) throw new Error("startRun requires commandKey");
  if (!actor?.id) throw new Error("startRun requires actor");

  const scope_hash = hashScope(scope);
  const preview_fingerprint = hashPreviewFingerprint(previewPayload);
  const correlation_id = correlationIdFor({ commandKey, actorId: actor.id, scopeHash: scope_hash });

  const { data: row, error } = await supabase
    .from("privileged_ops_runs")
    .insert({
      command_key: commandKey,
      actor_account_id: actor.id,
      actor_tier: actor.tier,
      scope,
      scope_hash,
      preview_fingerprint,
      intent_id: intentId,
      dry_run: !!dryRun,
      ip_address: ipAddress,
      session_id: session?.id ?? null,
      correlation_id,
      status: "running",
    })
    .select("id, started_at, correlation_id")
    .single();

  if (error) throw error;

  if (intentId) {
    attachIntentToRun(intentId, row.id).catch(() => {});
  }

  return { id: row.id, correlationId: row.correlation_id, startedAt: row.started_at };
}

// ─── Complete ────────────────────────────────────────────────────────

export async function completeRun(runId, summary = null) {
  if (!runId) return;
  const { error } = await supabase
    .from("privileged_ops_runs")
    .update({
      status: "success",
      completed_at: new Date().toISOString(),
      summary: summary ?? null,
    })
    .eq("id", runId);
  if (error) {
    logger.error({ err: error, runId, context: "opsRunLedger" }, "completeRun failed");
  }
}

// ─── Fail ────────────────────────────────────────────────────────────

export async function failRun(runId, err) {
  if (!runId) return;
  const payload =
    err && typeof err === "object"
      ? {
          message: err.message || String(err),
          code: err.code || null,
          status: err.status || null,
        }
      : { message: String(err) };
  const { error } = await supabase
    .from("privileged_ops_runs")
    .update({
      status: "failed",
      completed_at: new Date().toISOString(),
      error: payload,
    })
    .eq("id", runId);
  if (error) {
    logger.error({ err: error, runId, context: "opsRunLedger" }, "failRun failed");
  }
}

// ─── Recent / query ──────────────────────────────────────────────────

export async function recentRuns({ commandKey = null, limit = 50 } = {}) {
  const capped = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 50));
  let query = supabase
    .from("privileged_ops_runs")
    .select(
      "id, command_key, actor_account_id, actor_tier, dry_run, status, started_at, completed_at, summary, error, correlation_id",
    )
    .order("started_at", { ascending: false })
    .limit(capped);
  if (commandKey) query = query.eq("command_key", commandKey);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}
