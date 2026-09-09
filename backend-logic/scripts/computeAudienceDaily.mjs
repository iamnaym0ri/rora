#!/usr/bin/env node
// Existing Railway command retained. The reviewed implementation freezes at
// most one approximate snapshot per UTC month; it never rewrites raw history.
import { dayKey } from '../roraArch/contracts/audienceMetrics.js';
import { assertAudienceProcessingApproved } from '../roraArch/contracts/audiencePrivacy.js';
import { computeDay } from '../roraArch/services/audienceMetricsService.js';
import { assertLegalReleaseReady } from '../../shared/legal/releaseGuard.mjs';
import { logger } from '../shared/logger.js';
async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    process.stdout.write('Audience snapshot: --day=YYYY-MM-DD, --dry-run (read frozen result only), --backfill (read existing only). New collection is purpose-gated and limited to one frozen result per UTC month.\n');
    return;
  }
  if (args.some(a => a.startsWith('--days=') && a !== '--days=365') || args.some(a => !['--dry-run','--backfill','--days=365'].includes(a) && !a.startsWith('--day='))) {
    throw Object.assign(new Error('Use --help for supported snapshot arguments'), { code: 'invalid_audience_arguments' });
  }
  // Preserve the existing --backfill --days=365 command as a read-only request
  // for the selected frozen date, never a reconstruction of past birthdays.
  assertLegalReleaseReady();
  assertAudienceProcessingApproved();
  const day = dayKey(args.find(a => a.startsWith('--day='))?.slice(6) || new Date());
  const result = await computeDay(day, { backfill: args.includes('--backfill'), dryRun: args.includes('--dry-run') });
  logger.info({ day, persisted: result.persisted, available: Boolean(result.row?.available), reason: result.reason || result.row?.reason || null }, 'Audience snapshot job completed');
}
main().catch(error => { logger.error({ code: error.code || 'audience_job_failed' }, 'Audience snapshot job did not run'); process.exitCode = 1; });
