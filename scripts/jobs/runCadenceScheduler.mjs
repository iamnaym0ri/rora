#!/usr/bin/env node
/**
 * Hybrid Club Phase 5 — Open Hours Cadence scheduler runner (callable).
 *
 * This is the CALLABLE scheduler entry point. It is NOT a deployed recurring
 * production job: this repo has no background-job harness, so Phase 5 ships a
 * callable runner + documents the deployment hook gap (a cron / interval that
 * invokes this every minute). The Open Hours lounge read ALSO heals lazily on
 * each visit (closeDueRitualPrompts + runDueCadences), so a room stays alive at
 * population 1 even before this runner is wired to a scheduler.
 *
 * Each tick:
 *   1. closeDueRitualPrompts({ now }) — close every live ritual whose window
 *      has elapsed (cadence-linked prompts only; Hearth is never touched).
 *   2. runDueCadences({ now })        — spawn the next ritual for every active
 *      cadence whose next_run_at <= now (idempotent via the run-log unique key).
 *
 * Usage:
 *   node scripts/jobs/runCadenceScheduler.mjs            # run one tick
 *   node scripts/jobs/runCadenceScheduler.mjs --dry-run  # list what would spawn
 *   node scripts/jobs/runCadenceScheduler.mjs --verse 123  # scope to one verse
 *
 * Deployment hook (operational wiring, NOT done here):
 *   * Vercel Cron / a host crontab calling this every minute, OR
 *   * an internal admin route that invokes runDueCadences on a timer.
 */
import * as cadence from "../../backend-logic/verseArch/openHoursCadence/cadenceService.js";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const verseIdx = args.indexOf("--verse");
const verseId = verseIdx >= 0 && args[verseIdx + 1] ? Number(args[verseIdx + 1]) : null;

(async () => {
  const now = Date.now();
  try {
    const closed = await cadence.closeDueRitualPrompts({ now, verseId });
    const due = await cadence.runDueCadences({ now, dryRun, verseId });
    console.log(JSON.stringify({
      ok: true,
      at: new Date(now).toISOString(),
      dryRun,
      verseId: verseId || "all",
      closedRituals: closed.closed,
      closedPromptIds: closed.promptIds,
      dueCadences: due.dueCount,
      processed: due.processed,
      results: due.results,
    }, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(JSON.stringify({ ok: false, error: err?.message }, null, 2));
    process.exit(1);
  }
})();
