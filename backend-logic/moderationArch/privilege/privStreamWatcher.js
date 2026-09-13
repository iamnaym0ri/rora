// PRIVILEGED PORTAL STREAM — THE PRODUCER.
//
// A DURABLE ROW IS NOT AN EVENT PRODUCER.
//
// `platform_emergency_state` changing does not notify anybody. Neither does
// `automation_runtime_state`, nor a run reaching `reconciliation_required`.
// Adding an SSE route would have delivered nothing on its own: it would have
// held sockets open and heartbeat them while the state behind them moved.
//
// Three producers close that, and each covers what the others cannot:
//
//   1. DIRECT EMITS, from the privileged mutation paths. Immediate, and the
//      only one fast enough to satisfy the acceptance target. Covers a change
//      made through this portal on any instance, via the bus.
//
//   2. THIS WATCHER. A bounded snapshot poll of a small revision query. Covers
//      what (1) cannot see: a change made by another server, by a scheduler, by
//      the automation runner, or by an operator running SQL. It is what makes
//      the phrase "the live path" honest rather than "the live path, as long as
//      the change came through the portal".
//
//   3. THE RECONNECT SNAPSHOT. Every connect and every resync re-reads the
//      authoritative state, so a gap of any cause closes on reconnection.
//
// WHY A POLL AND NOT A DATABASE NOTIFY. PostgREST is the only database access
// this codebase has from the API tier; there is no LISTEN/NOTIFY path and no
// verified logical-replication consumer. Inventing one for four rows would be a
// new operational dependency for a problem three cheap reads solve. The poll is
// bounded, shared (ONE per instance regardless of how many operators are
// connected), and stops entirely when nobody is subscribed — the brief's
// "avoid background work for hidden/unsubscribed surfaces" applies to the
// server as much as to the browser.

import { logger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { emit } from "./privStreamBus.js";
import { privStreamSnapshot } from "./privStreamHub.js";
import { PRIV_FRAME, PRIV_TOPIC, privStreamLimits } from "./privStreamContract.js";
import { readGrowthRevision } from "../../roraArch/models/platformGrowthModel.js";

let timer = null;
let running = false;
const lastRevision = new Map();
const health = {
  startedAt: null,
  lastPollAt: null,
  lastPollOk: null,
  lastError: null,
  polls: 0,
  changesDetected: 0,
  consecutiveFailures: 0,
};

/**
 * A revision is a cheap, order-independent fingerprint of the state a topic
 * describes. It is compared, never displayed: the client always refetches the
 * authoritative payload, so a revision only has to change when the state does.
 */
function revisionOf(parts) {
  return parts.map((part) => (part === null || part === undefined ? "~" : String(part))).join("|");
}

async function pollEmergency() {
  const { data, error } = await supabase
    .from("platform_emergency_state")
    .select("state, activated_at, activated_by, message")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { topic: PRIV_TOPIC.EMERGENCY });
  return {
    topic: PRIV_TOPIC.EMERGENCY,
    revision: revisionOf([data?.state, data?.activated_at, data?.message]),
    // The projection is small and read-only: enough for a header to render the
    // banner without a refetch, and carrying no capability of any kind.
    data: { state: data?.state || "normal", activatedAt: data?.activated_at || null },
  };
}

async function pollAutomation() {
  const { data, error } = await supabase
    .from("automation_runtime_state")
    .select("posture, paused_reason, changed_at")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { topic: PRIV_TOPIC.AUTOMATION });
  return {
    topic: PRIV_TOPIC.AUTOMATION,
    // An ABSENT row is a real posture — `readRuntimeState` synthesizes "paused"
    // for it — so it gets a revision of its own rather than being conflated
    // with a read failure.
    revision: revisionOf([data ? data.posture : "row_absent", data?.paused_reason, data?.changed_at]),
    data: { posture: data ? data.posture : "paused", changedAt: data?.changed_at || null },
  };
}

async function pollOpenRuns() {
  const { count, error } = await supabase
    .from("privileged_ops_runs")
    .select("id", { count: "exact", head: true })
    .in("lifecycle_state", ["failed_after_effect", "verification_failed", "reconciliation_required"]);
  if (error) throw Object.assign(new Error(error.message), { topic: PRIV_TOPIC.OPEN_RUNS });
  return {
    topic: PRIV_TOPIC.OPEN_RUNS,
    revision: revisionOf([count]),
    // A count, not the rows: who may see WHICH runs is decided by the endpoint
    // the client refetches, not by this broadcast.
    data: { openRunCount: typeof count === "number" ? count : null },
  };
}

/**
 * Growth: has an account been created since the last poll?
 *
 * The account-creation path emits directly, so a signup on THIS instance is
 * immediate. This poll covers a signup completed on another instance when the
 * bus is not available, and the revision is index-backed on the primary key so
 * asking every few seconds costs nothing measurable. The projection is a time,
 * not an account: who signed up is the Users screen's business.
 */
async function pollGrowth() {
  let revision;
  try {
    revision = await readGrowthRevision();
  } catch (err) {
    throw Object.assign(new Error(err?.message || String(err)), { topic: PRIV_TOPIC.GROWTH });
  }
  return {
    topic: PRIV_TOPIC.GROWTH,
    revision: revisionOf([revision.latestId, revision.latestSignupAt]),
    data: { latestSignupAt: revision.latestSignupAt || null },
  };
}

/**
 * Which topics anyone on this instance is actually watching.
 *
 * The poll for a topic nobody is subscribed to is skipped entirely. With no
 * privileged operator connected, this watcher issues no queries at all.
 */
function subscribedTopics() {
  const snapshot = privStreamSnapshot();
  return new Set(Object.keys(snapshot.topics));
}

async function pollOnce() {
  health.polls += 1;
  health.lastPollAt = new Date().toISOString();

  const watching = subscribedTopics();
  const wanted = [];
  if (watching.has(PRIV_TOPIC.EMERGENCY)) wanted.push(pollEmergency);
  if (watching.has(PRIV_TOPIC.AUTOMATION)) wanted.push(pollAutomation);
  if (watching.has(PRIV_TOPIC.OPEN_RUNS)) wanted.push(pollOpenRuns);
  if (watching.has(PRIV_TOPIC.GROWTH)) wanted.push(pollGrowth);

  if (!wanted.length) {
    health.lastPollOk = true;
    health.consecutiveFailures = 0;
    return { polled: 0, changed: 0 };
  }

  const settled = await Promise.allSettled(wanted.map((fn) => fn()));
  let changed = 0;
  let failed = 0;

  for (const outcome of settled) {
    if (outcome.status === "rejected") {
      failed += 1;
      health.lastError = outcome.reason?.message || String(outcome.reason);
      continue;
    }
    const { topic, revision, data } = outcome.value;
    if (lastRevision.get(topic) === revision) continue;
    lastRevision.set(topic, revision);
    changed += 1;
    health.changesDetected += 1;
    // INVALIDATE, not "here is the new truth": the small projection rides along
    // for the header, and the client refetches the authoritative payload
    // through the endpoint that enforces its own authorization.
    emit({ topic, event: PRIV_FRAME.INVALIDATE, data: { source: "watcher", ...data }, revision });
  }

  health.lastPollOk = failed === 0;
  health.consecutiveFailures = failed === 0 ? 0 : health.consecutiveFailures + 1;
  return { polled: wanted.length, changed };
}

export function startPrivStreamWatcher() {
  if (timer) return;
  const limits = privStreamLimits();
  health.startedAt = new Date().toISOString();

  timer = setInterval(() => {
    // A poll that overruns its interval must not stack: a slow database would
    // otherwise turn one watcher into an unbounded queue of them.
    if (running) return;
    running = true;
    pollOnce()
      .catch((err) => {
        health.lastPollOk = false;
        health.lastError = err?.message || String(err);
        health.consecutiveFailures += 1;
        logger.warn({ err, context: "privStreamWatcher" }, "Privileged stream watcher poll failed");
      })
      .finally(() => { running = false; });
  }, limits.watchIntervalMs);
  timer.unref?.();
}

export function stopPrivStreamWatcher() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
  lastRevision.clear();
}

/**
 * Health, phrased so a heartbeat is never mistaken for freshness.
 *
 * `lastPollOk: false` with a live stream is precisely the state the UI must be
 * able to show: connected, and not fresh.
 */
export function privStreamWatcherHealth() {
  const limits = privStreamLimits();
  return {
    running: Boolean(timer),
    intervalMs: limits.watchIntervalMs,
    startedAt: health.startedAt,
    lastPollAt: health.lastPollAt,
    lastPollOk: health.lastPollOk,
    lastError: health.lastError,
    polls: health.polls,
    changesDetected: health.changesDetected,
    consecutiveFailures: health.consecutiveFailures,
    // Stated rather than implied: this is the floor for a change made outside
    // the portal. A change made THROUGH the portal is emitted immediately.
    externalChangeLatencyFloorMs: limits.watchIntervalMs,
  };
}

export const __test = Object.freeze({ pollOnce, pollGrowth, lastRevision, health });
