/**
 * Outreach draft expiry runner (Track A / A2a, R6).
 *
 * Moves every overdue `active` outreach draft to `expired` with a conditional
 * update, then closes its Verse through the Verse lifecycle authority
 * (`discardVerse` — status only, never a hard delete). It also finishes any
 * closure a previous run could not complete, and reconciles reservations a
 * dead request left unbound (their Verse, if one exists, is found through the
 * reserved slug and discarded).
 *
 * IDEMPOTENT: every write is conditional (`where status = 'active'`) or a
 * no-op on an already-closed Verse, so a second run — or two runs at once —
 * changes nothing the first did not. Expiry is ALSO enforced at read time by
 * the preview route, so a late or skipped run never extends access; this job
 * only tidies state and closes the Verse.
 *
 * It also enforces NAME RETENTION (Track A / A2c, R3): ninety days after a
 * draft ends, its community's public name is replaced by a marker. The row,
 * its id and its timestamps stay; the community stops being named.
 *
 * Runs regardless of RORA_OUTREACH_DRAFTS_ENABLED: closing drafts is always
 * safe, and turning the feature off must not leave drafts open forever.
 *
 *   node scripts/expireOutreachDrafts.mjs            # expire and close
 *   node scripts/expireOutreachDrafts.mjs --dry-run  # report only, no writes
 *
 * Suggested schedule: hourly (daily is enough; read-time expiry is the guard).
 * Requires the TRACK_A_2026-09-21_verse_outreach_drafts.sql migration.
 */
import { logger } from "../shared/logger.js";
import { outreachDraftModel } from "../verseArch/outreach/outreachDraftModel.js";
import { outreachDraftService } from "../verseArch/outreach/outreachDraftServiceInstance.js";
import { NAME_RETENTION_MS, STALE_RESERVATION_MS } from "../verseArch/outreach/outreachDraftService.js";

const dryRun = process.argv.includes("--dry-run");

try {
  if (dryRun) {
    const now = Date.now();
    const [overdue, stale, names] = await Promise.all([
      outreachDraftModel.listOverdueActive({ nowIso: new Date(now).toISOString() }),
      outreachDraftModel.listStaleUnbound({ beforeIso: new Date(now - STALE_RESERVATION_MS).toISOString() }),
      outreachDraftModel.listRedactableNames({ beforeIso: new Date(now - NAME_RETENTION_MS).toISOString() }),
    ]);
    logger.info({
      dryRun: true,
      overdue: overdue.length,
      staleReservations: stale.length,
      namesDue: names.length,
    }, "Outreach draft expiry (dry run) — no writes");
    process.exit(0);
  }

  const report = await outreachDraftService.expireOverdue();
  logger.info({ ...report }, "Outreach draft expiry complete");
  process.exit(report.closeFailed > 0 ? 1 : 0);
} catch (error) {
  logger.error({ err: error, where: "scripts.expireOutreachDrafts" }, "Outreach draft expiry failed");
  process.exit(1);
}
