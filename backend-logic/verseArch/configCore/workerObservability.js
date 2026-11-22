// =====================================================================
// Variant Layer — Config Core — Worker observability registry (Phase 3, Gate L §17)
// =====================================================================
//
// An in-memory, AGGREGATE-SAFE last-run registry for the Variant Layer background
// workers (the durable event poller and the drift scan). Each worker tick records
// last-started / last-succeeded timestamps, scanned / alert / processed counts,
// the durable cursor, halted state, a bounded safe error message, and the
// deployment version — so the health surface can report "independently verifiable
// last-success evidence" (D-031) WITHOUT leaking any event or config content.
//
// This is the fast QUERYABLE view within a deployment. It complements — it does
// NOT replace — the DURABLE persisted evidence:
//   - the poller's durable cursor lives in `event_consumer_cursors` (DB-backed,
//     independently queryable);
//   - each tick emits a durable, timestamped structured log line.
// The registry resets on process restart; the durable cursor + logs are the
// persistent backstop, so the "two distinct scheduled drift runs" closure proof
// (§17) never depends on this in-memory view alone.
//
// PUBLIC-safety: `getPublicWorkerHealth()` projects ONLY coarse fields safe for
// the unauthenticated /health surface (status + timestamps + counts + halted).
// It deliberately OMITS the raw cursor event id, poison event id, verse ids, and
// the error message text (those stay in `getWorkerObservability()` for operator
// scripts / logs). The brief §17 forbids exposing ids/secrets/config on /health.

const registry = new Map();

// Aggregate-safe metric fields a successful run may report. Anything not on this
// allowlist is dropped, so a caller can never accidentally leak event/config
// content through the summary.
const SAFE_SUMMARY_FIELDS = Object.freeze([
  "scanned", "alertCount", "processed", "cursor", "halted", "poisonEventId",
]);

function blankRecord(worker) {
  return {
    worker,
    lastStartedAt: null,
    lastSucceededAt: null,
    lastOutcome: null,        // 'succeeded' | 'failed' | 'halted'
    lastError: null,          // bounded safe message only
    totalRuns: 0,
    successRuns: 0,
    failRuns: 0,
    lastScanned: null,
    lastAlertCount: null,
    lastProcessed: null,
    lastCursor: null,
    lastHalted: false,
    lastPoisonEventId: null,
    deploymentVersion: null,
  };
}

function get(worker) {
  let rec = registry.get(worker);
  if (!rec) { rec = blankRecord(worker); registry.set(worker, rec); }
  return rec;
}

function safeError(err) {
  const msg = err && err.message != null ? String(err.message) : String(err ?? "");
  return msg.slice(0, 200); // bounded; operational only (no secret/channel/config)
}

export function recordWorkerStarted(worker, { deploymentVersion, now = Date.now } = {}) {
  const rec = get(worker);
  rec.lastStartedAt = new Date(now()).toISOString();
  rec.totalRuns += 1;
  if (deploymentVersion != null) rec.deploymentVersion = String(deploymentVersion);
  return rec;
}

export function recordWorkerSucceeded(worker, summary = {}, { now = Date.now } = {}) {
  const rec = get(worker);
  rec.lastSucceededAt = new Date(now()).toISOString();
  const halted = summary.halted === true;
  rec.lastOutcome = halted ? "halted" : "succeeded";
  rec.lastError = null;
  if (!halted) rec.successRuns += 1;
  // Copy ONLY allowlisted aggregate-safe metrics.
  const safe = {};
  for (const k of SAFE_SUMMARY_FIELDS) if (summary[k] !== undefined) safe[k] = summary[k];
  rec.lastScanned = safe.scanned ?? null;
  rec.lastAlertCount = safe.alertCount ?? null;
  rec.lastProcessed = safe.processed ?? null;
  rec.lastCursor = safe.cursor ?? null;
  rec.lastHalted = halted;
  rec.lastPoisonEventId = safe.poisonEventId ?? null;
  return rec;
}

export function recordWorkerFailed(worker, { error, now = Date.now } = {}) {
  const rec = get(worker);
  rec.lastOutcome = "failed";
  rec.lastError = safeError(error);
  rec.failRuns += 1;
  return rec;
}

// REFINEMENT List 03 part 4 (item 7): a job whose own work is done but that waits for a person (essential.account_
// deletion: completed deletions awaiting the operator's verification in the admin portal) is not "failed". It stays
// non-ok on /health as "awaiting_review"; its durable state and alerting are the caller's and are unchanged.
export function recordWorkerAwaitingReview(worker, { error, now = Date.now } = {}) {
  const rec = get(worker);
  rec.lastOutcome = "awaiting_review";
  rec.lastError = safeError(error);
  return rec;
}

// Full snapshot (operator/test view) — includes cursor + poison id (still no
// config/private content). Keyed by worker name.
export function getWorkerObservability() {
  const out = {};
  for (const [worker, rec] of registry.entries()) out[worker] = { ...rec };
  return out;
}

// Coarse per-worker STATUS for the public /health surface.
function coarseStatus(rec) {
  if (rec.lastStartedAt == null) return "idle";
  if (rec.lastHalted === true) return "halted";
  if (rec.lastOutcome === "failed") return "failed";
  if (rec.lastOutcome === "awaiting_review") return "awaiting_review";
  if (rec.lastOutcome === "succeeded") return "ok";
  return "unknown";
}

// PUBLIC-safe projection for /health: coarse status + timestamps + COUNTS +
// halted boolean + run tallies. NO cursor id, NO poison event id, NO verse ids,
// NO error text — the unauthenticated surface must not expose ids/secrets/config.
export function getPublicWorkerHealth() {
  const out = {};
  for (const [worker, rec] of registry.entries()) {
    out[worker] = {
      status: coarseStatus(rec),
      lastStartedAt: rec.lastStartedAt,
      lastSucceededAt: rec.lastSucceededAt,
      scanned: rec.lastScanned,
      alertCount: rec.lastAlertCount,
      processed: rec.lastProcessed,
      halted: rec.lastHalted,
      totalRuns: rec.totalRuns,
      successRuns: rec.successRuns,
    };
  }
  return out;
}

// Test seam — clear the registry between suites.
export function __resetWorkerObservability() { registry.clear(); }
