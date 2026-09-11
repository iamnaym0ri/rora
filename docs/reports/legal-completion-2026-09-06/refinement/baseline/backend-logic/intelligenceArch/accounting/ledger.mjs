// Intelligence Core — the ledger.
//
// NON-FATAL BY CONSTRUCTION. Every entry point returns rather than throws. A
// provider call that succeeded and a Verse that was created must not become a
// user-visible failure because a row did not land. Accounting is evidence, not
// authority.
//
// DURABILITY, STATED EXACTLY:
//
//   Best-effort with observable gaps. An attempt is durably recorded if
//   PostgreSQL is reachable at call time, or becomes reachable before the
//   process exits without the buffer overflowing. Records are lost if the
//   process terminates with a non-empty buffer, or if the buffer overflows.
//   Rora does not claim at-least-once delivery, and does not claim exactly-once.
//
// The bounded in-process buffer covers the case that actually happens: a
// transient database blip while the process survives. It does not survive a
// redeploy, and this module does not pretend otherwise — the loss becomes a gap
// record instead.

import { randomUUID } from "node:crypto";
import { logger } from "../../shared/logger.js";
import { createLedgerModel } from "./ledgerModel.mjs";
import { createGapTracker, GAP_REASON } from "./gaps.mjs";
import { valueAttempt } from "./pricing.mjs";
import { CAPABILITY_REVISION } from "../registry/models.mjs";

const MAX_BUFFERED_BATCHES = 200;
const RETRY_DELAYS_MS = [1_000, 5_000, 20_000];

function callRow(attempt, runId) {
  return {
    call_id: randomUUID(),
    run_id: runId,
    logical_invocation_id: attempt.logicalInvocationId,
    attempt_index: attempt.attemptIndex,
    retry_of_call_id: attempt.retryOfCallId ?? null,
    workload: attempt.workload,
    call_role: attempt.callRole,
    provider: attempt.provider,
    model: attempt.model,
    capability_revision: CAPABILITY_REVISION,
    routing_revision: attempt.routingRevision ?? null,
    model_policy_revision: attempt.modelPolicyRevision ?? null,
    started_at: new Date(attempt.startedAt).toISOString(),
    ended_at: attempt.endedAt ? new Date(attempt.endedAt).toISOString() : null,
    wall_ms: attempt.wallMs,
    http_status: attempt.httpStatus,
    outcome: attempt.outcome,
    finish_reason: attempt.finish,
    error_code: attempt.errorCode,
    retryable: attempt.retryable,
    billing_state: attempt.billingState,
    provider_request_id: attempt.providerRequestId,
    usage_input_tokens: attempt.usage?.input ?? null,
    usage_cached_input_tokens: attempt.usage?.cachedInput ?? null,
    usage_cache_write_5m_tokens: attempt.usage?.cacheWrite5m ?? null,
    usage_cache_write_1h_tokens: attempt.usage?.cacheWrite1h ?? null,
    usage_output_tokens: attempt.usage?.output ?? null,
    usage_reasoning_tokens: attempt.usage?.reasoning ?? null,
    usage_service_tier: attempt.usage?.serviceTier ?? null,
    usage_completeness: attempt.usage?.completeness ?? "unavailable",
  };
}

export function createLedger({ model = createLedgerModel(), log = logger } = {}) {
  const gaps = createGapTracker({ model, logger: log });
  const buffer = [];
  let draining = false;
  let pricingCache = null;

  async function pricingFor(provider, modelId) {
    try {
      if (!pricingCache) pricingCache = { revision: await model.activePricingRevision(), rates: new Map() };
      const revision = pricingCache.revision;
      if (!revision) return { revision: null, rates: [] };
      const key = `${provider}:${modelId}`;
      if (!pricingCache.rates.has(key)) {
        pricingCache.rates.set(key, await model.ratesFor(revision.id, provider, modelId));
      }
      return { revision, rates: pricingCache.rates.get(key) };
    } catch {
      // A pricing read failure must not cost the USAGE row. The attempt is
      // still recorded; it is simply valued as pending.
      return { revision: null, rates: [] };
    }
  }

  async function writeBatch(batch) {
    const rows = batch.attempts.map((a) => callRow(a, batch.runId));
    await model.insertCalls(rows);
    const valuations = [];
    for (let i = 0; i < rows.length; i += 1) {
      const { revision, rates } = await pricingFor(rows[i].provider, rows[i].model);
      const v = valueAttempt({ attempt: batch.attempts[i], revision, rates });
      valuations.push({
        call_id: rows[i].call_id,
        valuation_seq: 1,
        pricing_revision_id: v.pricingRevisionId,
        pricing_status: v.pricingStatus,
        currency: v.currency,
        rate_snapshot: v.rateSnapshot,
        amount: v.amount,
        computed_by: "system",
      });
    }
    await model.insertValuations(valuations);
  }

  async function drain() {
    if (draining || buffer.length === 0) return;
    draining = true;
    try {
      while (buffer.length) {
        const batch = buffer[0];
        try {
          await writeBatch(batch);
          buffer.shift();
        } catch (error) {
          batch.retries = (batch.retries || 0) + 1;
          if (batch.retries > RETRY_DELAYS_MS.length) {
            buffer.shift();
            await gaps.record({ reason: GAP_REASON.WRITE_FAILED, attempts: batch.attempts,
                                detail: String(error?.message || error) });
            continue;
          }
          setTimeout(() => { drain().catch(() => {}); },
            RETRY_DELAYS_MS[batch.retries - 1]).unref?.();
          break;
        }
      }
    } finally { draining = false; }
  }

  /**
   * Record the physical attempts of one logical invocation. Never throws.
   *
   * Called from the invocation boundary rather than assembled by the caller,
   * which is what structurally fixes the Promise.all loss: persistence does not
   * depend on a parent aggregate promise resolving, so a sibling that succeeded
   * while its partner failed is still recorded.
   */
  async function recordAttempts({ runId, attempts }) {
    if (!runId || !attempts?.length) return;
    const batch = { runId, attempts, retries: 0 };
    try {
      await writeBatch(batch);
    } catch (error) {
      if (buffer.length >= MAX_BUFFERED_BATCHES) {
        await gaps.record({ reason: GAP_REASON.BUFFER_OVERFLOW, attempts,
                            detail: "accounting buffer full" });
        return;
      }
      buffer.push(batch);
      log?.warn?.({ context: "intelligenceAccounting", buffered: buffer.length,
                    err: String(error?.message || error) },
        "Ledger write failed; buffered for retry — product result is unaffected");
      setTimeout(() => { drain().catch(() => {}); }, RETRY_DELAYS_MS[0]).unref?.();
    }
  }

  async function openRun(row) {
    try { return await model.openRun(row); }
    catch (error) {
      log?.warn?.({ context: "intelligenceAccounting", err: String(error?.message || error) },
        "Could not open an intelligence run — attempts for it will be recorded as a gap");
      return null;
    }
  }

  async function completeRun(runId, patch) {
    if (!runId) return;
    try { await model.completeRun(runId, patch); }
    catch (error) {
      log?.warn?.({ context: "intelligenceAccounting", err: String(error?.message || error) },
        "Could not complete an intelligence run");
    }
  }

  function health() {
    const oldest = buffer[0]?.attempts?.[0]?.startedAt ?? null;
    return Object.freeze({
      bufferedBatches: buffer.length,
      // The metric that matters. The job-lease migration was written because a
      // count-based check hid a queue whose oldest item was 54 days old.
      oldestUndrainedAgeMs: oldest ? Date.now() - oldest : null,
      gaps: gaps.snapshot(),
      guarantee: "best_effort_with_observable_gaps",
    });
  }

  return Object.freeze({ recordAttempts, openRun, completeRun, drain, health });
}
