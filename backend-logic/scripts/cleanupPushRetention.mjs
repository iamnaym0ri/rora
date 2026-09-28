// Normally run by accountLifecycleScheduler; this bounded pass shares its lease.
import { runMobileRetentionOnce } from '../roraArch/services/mobileRetentionService.js';
import { logger } from '../shared/logger.js';
import { deliveryHealth } from '../pushArch/pushDeliveryModel.js';
try {
  if (process.argv.includes('--dry-run')) {
    logger.info({ context: 'push.retention', dryRun: true, health: await deliveryHealth() }, 'Push retention dry run; nothing deleted');
  } else await runMobileRetentionOnce('push_retention');
} catch (error) { logger.error({ code: error.code, context: 'push.retention' }, 'Push retention failed'); process.exitCode = 1; }
