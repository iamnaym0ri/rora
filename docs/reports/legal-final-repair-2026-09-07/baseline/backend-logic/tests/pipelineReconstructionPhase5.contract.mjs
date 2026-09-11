/**
 * Phase 5 contract — Tracker truth alignment.
 *
 * The Tracker's COMPUTATIONAL ENGINE is correct and is deliberately untouched:
 * independent recalculation against production agreed with persisted state.
 * Everything asserted here is about what surrounds it.
 *
 * The defects, all observed in production:
 *
 *   - `version: 2` described the SHAPE, so a snapshot produced by a superseded
 *     algorithm was indistinguishable from a current one. Every stale snapshot
 *     observed said `version: 2`.
 *   - The snapshot was written by read-modify-write of the WHOLE acc_settings
 *     document, so two overlapping refreshes could drop each other's UNRELATED
 *     settings. Telemetry showed clustered duplicate recomputations, so that
 *     race was live.
 *   - `taste.tracking` / `taste.resetAt` reached the keyword lately lane and
 *     were ignored by the embedding lane — which is the lane that actually
 *     produces the lately vector. A paused tracker kept advancing.
 *   - Every surface re-derived status, priority, headline and "trust" for
 *     itself, so one snapshot rendered as different numbers in different places.
 *   - Refresh coalescing covered only the background kick; forced refreshes,
 *     which is what user interactions trigger, went straight past it.
 *
 * Run: node tests/pipelineReconstructionPhase5.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const model = fs.readFileSync(new URL("../verseArch/verseModel.js", import.meta.url), "utf8");
const sql = fs.readFileSync(
  new URL("../scripts/sql/2026-09-02_verse_tracker_snapshots.sql", import.meta.url),
  "utf8",
);

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── 1. The engine is untouched ─────────────────────────────────────────────
{
  // These are the computational steps the recon verified as correct. If a later
  // edit removes one, this phase's premise no longer holds.
  for (const marker of [
    "classifyEmbAgainstCanonicals",
    "computeLatelyTasteEmb",
    "buildTrackerSnapshot",
    "embClassificationToTasteVec",
  ]) {
    ok(service.includes(marker), `the tracker engine step ${marker} must remain`);
  }
}

// ── 2. Versioning that can actually invalidate ─────────────────────────────
{
  ok(/snapshot\.schemaVersion = TRACKER_SCHEMA_VERSION;/.test(service),
     "the snapshot must carry a schema version");
  ok(/snapshot\.engineRevision = TRACKER_ENGINE_REVISION;/.test(service),
     "the snapshot must carry an engine revision — the field whose absence hid stale snapshots");
  ok(/engine_revision        text        NOT NULL/.test(sql),
     "the column must be NOT NULL, so an unstamped row cannot exist");

  // The census must treat a superseded engine as stale regardless of age.
  ok(
    /WHEN t\.engine_revision <> p_engine_revision THEN 'engine_revision_superseded'/.test(sql),
    "a superseded engine revision must be reported as its own reason",
  );
  ok(
    /t\.engine_revision <> p_engine_revision OR t\.computed_at < p_stale_before/.test(sql),
    "staleness must be engine revision OR age, not age alone",
  );
}

// ── 3. Persistence cannot clobber unrelated settings ───────────────────────
{
  // The clobbering write must be gone from the tracker path specifically.
  const refresh = service.slice(
    service.indexOf("async function computeAestheticTrackerSnapshot({"),
    service.indexOf("async function ensureTrackerSnapshot({"),
  );
  ok(refresh.length > 0, "the tracker compute function must be locatable");
  ok(
    !/aesthetic_tracker: snapshot/.test(refresh),
    "the tracker must no longer be written into the shared acc_settings document",
  );
  ok(
    !/updateAccSettingsForSubAccId\(resolvedSubAcc\.id, nextAcc\)/.test(refresh),
    "the whole-document read-modify-write must be gone",
  );
  ok(
    /verseModel\.writeTrackerSnapshot\(\{/.test(refresh),
    "the snapshot must be written to its own table",
  );

  // Compare-and-swap, end to end.
  ok(/expectedRevision: existingSnapshotRevision/.test(refresh),
     "the write must carry the revision the caller read");
  ok(/const existingSnapshotRevision = storedSnapshotRow\?\.revision \?\? null;/.test(service),
     "the read must capture the revision for the CAS");
  ok(/AND t\.revision      = p_expected_revision/.test(sql),
     "the update must only land on the expected revision");
  ok(/ON CONFLICT \(subaccount_id, verse_type\) DO NOTHING/.test(sql),
     "a concurrent first write must lose rather than overwrite");
  ok(
    /snapshot_write_superseded/.test(refresh),
    "a refused write must be observable, not silent",
  );

  // The legacy blob stays readable so nothing breaks on landing.
  ok(
    /storedSnapshotRow\?\.payload \|\| getTrackerFromAccSettings\(acc\)/.test(service),
    "the reader must prefer the table and fall back to the legacy copy",
  );
}

// ── 4. Pause and reset gate EVERY lately lane ──────────────────────────────
{
  ok(
    /const trackingControls = evaluateTrackingControls\(/.test(service),
    "tracking controls must be evaluated through the shared contract",
  );
  ok(
    /const gatedRecentEvents = !trackingControls\.mayAdvance/.test(service),
    "the EVENT LIST must be gated, so no lane can bypass the control",
  );
  ok(
    /computeLatelyTasteEmb\(gatedRecentEvents, featureByPostId/.test(service),
    "the embedding lane must read the gated events — it ignored the controls entirely before",
  );
  ok(
    /events: gatedRecentEvents,/.test(service),
    "the keyword lane must read the same gated events",
  );
  // Exclude the function's own declaration, whose parameter is also named
  // `recentEvents` — the assertion is about CALL sites.
  ok(
    !/(?<!function )computeLatelyTasteEmb\(recentEvents,/.test(service),
    "no lane may be CALLED with the ungated event list",
  );
  ok(
    /if \(trackingControls\.paused\) snapshot\.status = TRACKER_STATUS\.PAUSED;/.test(service),
    "a paused tracker must surface as a paused status",
  );

  // Executed: pausing must empty the event list, and a reset must trim it.
  const gate = (mayAdvance, resetAtMs, events) =>
    !mayAdvance ? [] : (Number.isFinite(resetAtMs)
      ? events.filter((t) => t >= resetAtMs)
      : events);
  ok(gate(false, NaN, [1, 2, 3]).length === 0, "paused means no events advance the tracker");
  ok(gate(true, 2, [1, 2, 3]).length === 2, "a reset boundary trims older events");
  ok(gate(true, NaN, [1, 2, 3]).length === 3, "with no reset, every event is kept");
}

// ── 5. Refresh coalescing covers FORCED refreshes too ──────────────────────
{
  ok(
    /const _trackerRefreshPromises = new Map\(\);/.test(service),
    "there must be a single-flight promise map",
  );
  ok(
    /const inFlight = _trackerRefreshPromises\.get\(key\);\s*\n\s*if \(inFlight\) \{/.test(service),
    "a concurrent caller must JOIN the in-flight refresh",
  );
  ok(/refresh_joined_inflight/.test(service), "joining must be observable");
  ok(
    /if \(!args\?\.force\) \{[\s\S]{0,400}TRACKER_REFRESH\.minIntervalMs/.test(service),
    "a minimum interval must apply to non-forced refreshes",
  );
  // The wrapper must carry the ORIGINAL name, so all existing call sites are
  // covered without being edited — a rename would leave them on the raw path.
  ok(
    /async function refreshAestheticTrackerSnapshot\(args\) \{/.test(service),
    "the coalescing wrapper must keep the original function name",
  );
  ok(
    /async function computeAestheticTrackerSnapshot\(\{/.test(service),
    "the real implementation must be renamed behind the wrapper",
  );
  ok(
    (service.match(/await computeAestheticTrackerSnapshot\(/g) || []).length === 1,
    "only the wrapper may invoke the real implementation",
  );
}

// ── 6. The backend authors presentation ────────────────────────────────────
{
  ok(/snapshot\.priority =/.test(service), "priority must be authored by the backend");
  ok(/snapshot\.metrics = \{/.test(service), "metrics must be authored by the backend");
  ok(/snapshot\.widget = \{/.test(service), "the widget block must be authored by the backend");

  // ONE user-facing number. Clients were each computing their own percentage,
  // and raw confidence differs materially from the support-adjusted value.
  ok(/confidence: Number\(confidence\.toFixed\(4\)\)/.test(service), "raw confidence must be exposed");
  ok(/support: Number\(support\.toFixed\(4\)\)/.test(service), "support must be exposed separately");
  ok(/displayed,/.test(service), "the single renderable number must be named `displayed`");

  // The gate phone and profile tags were violating.
  ok(
    /mayDisplayIdentity: snapshot\.status === TRACKER_STATUS\.READY/.test(service),
    "identity labels must be gated on READY, authored once",
  );
  ok(
    /headline:\s*\n?\s*snapshot\.status === TRACKER_STATUS\.PAUSED \? "Tracking paused"/.test(service),
    "the headline must be authored, including the paused case",
  );
}

// ── 7. The rebuild sweep is bounded ────────────────────────────────────────
{
  ok(
    /export async function rebuildStaleTrackerSnapshots\(\{/.test(service),
    "a rebuild sweep must exist for the stale and missing snapshots",
  );
  const sweep = service.slice(
    service.indexOf("export async function rebuildStaleTrackerSnapshots({"),
    service.indexOf("// ── Tracker refresh coalescing"),
  );
  ok(/limit = TRACKER_REFRESH\.rebuildBatchSize/.test(sweep), "the batch must be bounded by contract");
  ok(
    !/force: true/.test(sweep),
    "the sweep must NOT force — otherwise it bypasses the interval guard and becomes the storm it exists to fix",
  );
  ok(
    /listStaleTrackerSnapshots/.test(sweep),
    "the sweep must use the census rather than scanning",
  );
  // The census must not transfer payloads it is about to replace.
  ok(
    /RETURNS TABLE \(\s*\n\s*subaccount_id bigint,\s*\n\s*revision      bigint,\s*\n\s*reason        text\s*\n\s*\)/.test(sql),
    "the census must return ids and reasons only, never payloads",
  );
}

// ── 8. Model boundary ──────────────────────────────────────────────────────
{
  for (const fn of ["readTrackerSnapshot", "writeTrackerSnapshot", "listStaleTrackerSnapshots"]) {
    ok(new RegExp(`export async function ${fn}\\(`).test(model), `${fn} must exist`);
  }
  ok(
    /return row \|\| null;/.test(model),
    "a refused CAS write must return null rather than throwing — it is a normal outcome under coalescing",
  );
}

// ── 9. Additive and reversible ─────────────────────────────────────────────
{
  ok(!/\bALTER TABLE\b(?![^;]*verse_tracker_snapshots)/.test(sql),
     "no existing table may be altered");
  ok(/ENABLE ROW LEVEL SECURITY/.test(sql), "a taste profile table must have RLS enabled");
  ok(
    /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.verse_tracker_snapshots TO service_role;/.test(sql),
    "grants must be service_role only",
  );
  ok(/REVOKE ALL ON TABLE public\.verse_tracker_snapshots FROM PUBLIC, anon, authenticated;/.test(sql),
     "the table must be revoked from anon/authenticated");
  ok(/DROP TABLE IF EXISTS public\.verse_tracker_snapshots;/.test(sql),
     "a rollback block must be present");
}

console.log(`pipelineReconstructionPhase5.contract: ${checks} checks passed`);
