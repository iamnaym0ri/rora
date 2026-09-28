// Normally run by accountLifecycleScheduler; this bounded pass shares its lease.
import { runMobileRetentionOnce } from '../roraArch/services/mobileRetentionService.js';
import { logger } from '../shared/logger.js';
try { await runMobileRetentionOnce('action_receipts'); }
catch (error) { logger.error({ code: error.code, context: 'reliableActions.retention' }, 'Receipt cleanup failed'); process.exitCode = 1; }
