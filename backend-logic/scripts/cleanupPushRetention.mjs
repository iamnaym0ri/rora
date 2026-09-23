/**
 * Push retention — Railway Cron service, daily.
 *
 * Two records age out here, and they age out for different reasons:
 *
 *   * A TERMINAL delivery (accepted, failed, expired or suppressed) is
 *     bookkeeping. It answers "did this reach the provider" for as long as
 *     anyone might ask, and then it is noise. Thirty days.
 *   * A RETIRED installation — disabled by the provider, or detached and
 *     never re-attached — holds a sealed device token. That is a provider
 *     credential about a person, and keeping one for a device that has not
 *     come back is exactly the kind of quiet accumulation a data inventory is
 *     supposed to prevent. Ninety days, matching the attachment window.
 *
 * Neither figure touches the authoritative notification: `inbox_events` keeps
 * its own retention, run by `cleanupInboxRetention.js`. Deleting a delivery
 * record never deletes the notification it announced.
 *
 *   node scripts/cleanupPushRetention.mjs [--dry-run]
 */
import { logger } from "../shared/logger.js";
import * as installationModel from "../pushArch/pushInstallationModel.js";
import * as deliveryModel from "../pushArch/pushDeliveryModel.js";

const dryRun = process.argv.includes("--dry-run");

const DELIVERY_RETENTION_DAYS = Number(process.env.RORA_PUSH_DELIVERY_RETENTION_DAYS || 30);
const INSTALLATION_RETENTION_DAYS = Number(process.env.RORA_PUSH_INSTALLATION_RETENTION_DAYS || 90);

const ago = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

try {
  const deliveryCutoff = ago(DELIVERY_RETENTION_DAYS);
  const installationCutoff = ago(INSTALLATION_RETENTION_DAYS);

  if (dryRun) {
    const health = await deliveryModel.deliveryHealth();
    logger.info(
      { context: "push.retention", dryRun: true, deliveryCutoff, installationCutoff, health },
      "Push retention dry run; nothing deleted",
    );
    process.exitCode = 0;
  } else {
    const deliveries = await deliveryModel.deleteTerminalBefore(deliveryCutoff);
    const installations = await installationModel.deleteRetiredBefore(installationCutoff);
    logger.info(
      { context: "push.retention", deliveries, installations, deliveryCutoff, installationCutoff },
      "Push retention swept",
    );
    process.exitCode = 0;
  }
} catch (error) {
  // A missing store is not a failure: it is a deployment where the migration
  // has not been applied, and a cron that exits 1 nightly for that reason
  // trains people to ignore it.
  if (installationModel.isPushStoreMissing(error) || deliveryModel.isPushStoreMissing(error)) {
    logger.info({ context: "push.retention" }, "Push store is not present; nothing to sweep");
    process.exitCode = 0;
  } else {
    logger.error({ err: error, context: "push.retention" }, "Push retention sweep failed");
    process.exitCode = 1;
  }
}
