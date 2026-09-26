import { assertMobileSchemaReady } from '../pushArch/mobileReleasePrerequisites.js';
import { logger } from '../shared/logger.js';
try {
  await assertMobileSchemaReady();
  logger.info({ context: 'mobile.releasePreflight' }, 'Mobile schema prerequisites present');
} catch (error) {
  logger.error({ code: error.code, missing: error.missing, context: 'mobile.releasePreflight' }, 'Rollout blocked: reviewed migrations must precede this build, even with push disabled');
  process.exitCode = 1;
}
