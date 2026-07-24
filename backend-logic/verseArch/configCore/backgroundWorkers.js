// =====================================================================
// Variant Layer — Config Core — Background workers (Phase 3, §20.3 + §22)
// =====================================================================
//
// Three in-process interval workers, each gated before work (checked every
// tick, so toggling the flag OFF stops the work without a restart) and each tick
// fully wrapped so a failure can NEVER crash the server:
//
//   1. Durable event poller (§22) — drains the `invalidation` logical consumer
//      over verse_events, broadcasting a bounded stale-signal per event as a
//      DURABLE backup to the synchronous emit in the writers. Cursor advances
//      only after a handler succeeds (crash-safe), via the SECURITY DEFINER
//      advance RPC (service_role has no cursor DML). Poison events HALT the
//      consumer (logged, never skipped). Uses a SEPARATE consumer name so future
//      member.notice/purge/analytics consumers start independently (§22.2).
//   2. Recurring drift scan (§20.3) — read-only audit comparing each canonical
//      Verse's current legacy source against its revision-1 cutover baseline;
//      alerts on an unexpected raw legacy-source change (the DB guard already
//      blocks canonical builder_config writes, so this is the independent check).
//   3. Channel Hub attachment cleanup — claims at most 100 expired,
//      uncommitted private stages under a lease, rechecks relational commit
//      truth immediately before deletion, and retries without deleting any
//      committed object. Its dedicated environment flag defaults OFF.
//
// Flags default OFF, so importing/starting this is dormant until an operator opts
// in. Aggregate-safe logs only (verse ids + counts; never config/private data).

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { getRolloutFlags } from "./rolloutFlags.js";
import { configCoreModel } from "./configCoreModel.js";
import { drainConsumer, KNOWN_CONSUMERS as POLLER_CONSUMERS } from "./verseEventPoller.js";
import { runDriftScan } from "./configDriftJob.js";
import { broadcastVerseConfigInvalidation } from "./invalidationBroadcast.js";
import { TRANSLATOR_VERSION } from "./legacyTranslator.js";
import {
  recordWorkerStarted,
  recordWorkerSucceeded,
  recordWorkerFailed,
} from "./workerObservability.js";
import { getDeployedVersion } from "../../shared/deploymentVersion.js";
import {
  isAttachmentCleanupEnabled,
  drainAttachmentCleanupWorker,
  runAttachmentCleanupTick,
} from "../channelHub/attachments/attachmentCleanupWorker.js";

// Observability worker keys (also the keys surfaced on /health).
export const WORKER_KEYS = Object.freeze({
  POLLER: "poller",
  DRIFT: "drift",
  ATTACHMENT_CLEANUP: "channel_hub_attachment_cleanup",
});

// Poller model over the durable cursor + events (service_role SELECT + the
// SECURITY DEFINER advance RPC — no direct cursor DML).
const pollerModel = {
  readCursor: (consumerName) => configCoreModel.readConsumerCursor(consumerName),
  readEventsAfter: (afterId, batchSize) => configCoreModel.readEventsAfter(afterId, batchSize),
  advanceCursor: (consumerName, expected, newPos) =>
    configCoreModel.rpcAdvanceEventCursor({ consumerName, expectedLastEventId: expected, newLastEventId: newPos }),
};

// Idempotent invalidation handler: re-broadcast the bounded stale-signal for the
// event's Verse. Safe to run repeatedly (clients just refetch). Best-effort, but
// the poller only advances the cursor if this RESOLVES — so a persistent
// broadcast outage halts the consumer rather than losing the signal.
async function invalidationHandler(ev) {
  const r = await broadcastVerseConfigInvalidation({
    verseId: ev.verse_id,
    configRevision: ev.config_revision,
    eventType: ev.event_type || "config.applied",
    subjectType: ev.subject_type || "verse_config",
  });
  // broadcastVerseConfigInvalidation never throws; treat a transport failure as a
  // handler failure so the poller retries/halts instead of silently dropping it.
  if (r && r.emitted === false) throw new Error(`invalidation broadcast failed: ${r.error || "unknown"}`);
}

// Drift model (supabase; service_role SELECT).
const driftModel = {
  async listCanonicalVerses() {
    const { data, error } = await supabase.from("verse_configs").select("verse_id").eq("config_authority", "canonical");
    if (error) throw error;
    return (data || []).map((r) => ({ verse_id: r.verse_id }));
  },
  async readRevisionOneProvenance(verseId) {
    const { data, error } = await supabase.from("verse_config_revisions").select("impact").eq("verse_id", verseId).eq("revision", 1).maybeSingle();
    if (error) throw error;
    return data?.impact?.provenance || null;
  },
  async readBuilderConfig(verseId) {
    const { data, error } = await supabase.from("verses").select("builder_config").eq("verse_id", verseId).maybeSingle();
    if (error) throw error;
    return data?.builder_config || null;
  },
};

let started = false;
let pollerTimer = null;
let driftTimer = null;
let attachmentCleanupTimer = null;

async function pollerTick() {
  if (!getRolloutFlags().eventPollerEnabled) return;
  const version = getDeployedVersion().short;
  recordWorkerStarted(WORKER_KEYS.POLLER, { deploymentVersion: version });
  try {
    const r = await drainConsumer({ model: pollerModel, consumerName: POLLER_CONSUMERS.INVALIDATION, handler: invalidationHandler, batchSize: 100, maxBatches: 20 });
    // Durable last-success evidence: the cursor persists in event_consumer_cursors;
    // the registry records the queryable timestamp + counts (no event contents).
    recordWorkerSucceeded(WORKER_KEYS.POLLER, {
      processed: r.totalProcessed, cursor: r.cursor, halted: r.halted, poisonEventId: r.poisonEventId,
    });
    if (r.halted) {
      logger.error({ context: "vl.poller", consumer: POLLER_CONSUMERS.INVALIDATION, poisonEventId: r.poisonEventId, cursor: r.cursor, deploymentVersion: version }, "Variant Layer poller HALTED on a poison event");
    } else if (r.totalProcessed > 0) {
      logger.info({ context: "vl.poller", consumer: POLLER_CONSUMERS.INVALIDATION, processed: r.totalProcessed, cursor: r.cursor, deploymentVersion: version }, "Variant Layer poller processed events");
    }
  } catch (err) {
    recordWorkerFailed(WORKER_KEYS.POLLER, { error: err });
    logger.warn({ context: "vl.poller", err: String(err && err.message) }, "Variant Layer poller tick failed (will retry next interval)");
  }
}

async function driftTick() {
  if (!getRolloutFlags().driftJobEnabled) return;
  const version = getDeployedVersion().short;
  recordWorkerStarted(WORKER_KEYS.DRIFT, { deploymentVersion: version });
  try {
    const r = await runDriftScan({ model: driftModel, expectedTranslatorVersion: TRANSLATOR_VERSION });
    // Durable, timestamped evidence of a distinct scheduled run (the log line);
    // the registry records the queryable last-started/succeeded + scanned/alerts.
    recordWorkerSucceeded(WORKER_KEYS.DRIFT, { scanned: r.scanned, alertCount: r.alerts.length });
    if (r.alerts.length > 0) {
      logger.error({ context: "vl.drift", scanned: r.scanned, alerts: r.alerts.map((a) => ({ verseId: a.verseId, status: a.status })), classified: r.classified, deploymentVersion: version }, "Variant Layer drift scan RAISED alerts (unexpected legacy-source change)");
    } else {
      logger.info({ context: "vl.drift", scanned: r.scanned, ok: r.ok, classified: r.classified, deploymentVersion: version }, "Variant Layer drift scan clean");
    }
  } catch (err) {
    recordWorkerFailed(WORKER_KEYS.DRIFT, { error: err });
    logger.warn({ context: "vl.drift", err: String(err && err.message) }, "Variant Layer drift scan tick failed (will retry next interval)");
  }
}

async function attachmentCleanupTick() {
  if (!isAttachmentCleanupEnabled()) return;
  const version = getDeployedVersion().short;
  recordWorkerStarted(WORKER_KEYS.ATTACHMENT_CLEANUP, { deploymentVersion: version });
  try {
    const result = await runAttachmentCleanupTick();
    if (!result.enabled) return;
    recordWorkerSucceeded(WORKER_KEYS.ATTACHMENT_CLEANUP, {
      scanned: result.claimed,
      processed: result.cleaned,
      alertCount: result.failed,
    });
  } catch (err) {
    recordWorkerFailed(WORKER_KEYS.ATTACHMENT_CLEANUP, { error: err });
  }
}

/**
 * Start the Variant Layer background workers. Idempotent (safe to call once at
 * boot). Intervals are created unconditionally but each tick short-circuits when
 * its flag is OFF, so flags can be flipped at runtime without a restart.
 */
export function startVariantLayerWorkers({
  pollerIntervalMs = 30_000,
  driftIntervalMs = 15 * 60_000,
  attachmentCleanupIntervalMs = 5 * 60_000,
} = {}) {
  if (started) return { started: false, reason: "already_started" };
  started = true;
  pollerTimer = setInterval(() => { pollerTick(); }, pollerIntervalMs);
  driftTimer = setInterval(() => { driftTick(); }, driftIntervalMs);
  attachmentCleanupTimer = setInterval(() => { attachmentCleanupTick(); }, attachmentCleanupIntervalMs);
  if (typeof pollerTimer.unref === "function") pollerTimer.unref();
  if (typeof driftTimer.unref === "function") driftTimer.unref();
  if (typeof attachmentCleanupTimer.unref === "function") attachmentCleanupTimer.unref();
  logger.info({
    context: "vl.workers",
    pollerIntervalMs,
    driftIntervalMs,
    attachmentCleanupIntervalMs,
  }, "Variant Layer background workers started (gated by flags)");
  return { started: true };
}

export async function stopVariantLayerWorkers() {
  if (pollerTimer) clearInterval(pollerTimer);
  if (driftTimer) clearInterval(driftTimer);
  if (attachmentCleanupTimer) clearInterval(attachmentCleanupTimer);
  pollerTimer = driftTimer = attachmentCleanupTimer = null;
  started = false;
  await drainAttachmentCleanupWorker();
}

// Re-export for callers/tests.
export { POLLER_CONSUMERS as KNOWN_CONSUMERS };
