// PS-LEGAL-API-041 `deployed_scheduling` (PLATFORM-SWEEP): an essential
// maintenance job that keeps failing reaches the operator by email, not only
// the logs. The account-deletion purge is one of these jobs: a request that
// stalls on a cleanup step, a lease or a legal hold must be noticed, because
// a saved request is not a deletion.
//
// The same shape as the media cleanup alert (mediaArch/mediaOperatorAlert.js):
// the existing transactional sender and the operator inbox; the message names
// the job and its constant error code only, never an account, request id or
// provider text. A missing route is logged, never thrown into the scheduler.
import { logger } from "../../shared/logger.js";

// Sustained, not transient: three failed claimed runs in a row, the first at
// least ten minutes ago. While a job keeps failing, one reminder every six hours.
export const SUSTAINED_FAILURES = 3;
export const SUSTAINED_MS = 10 * 60 * 1000;
export const REPEAT_MS = 6 * 60 * 60 * 1000;

const JOB_HINT = {
  "essential.account_deletion": "A due deletion has not completed. Inspect its cleanup steps or legal hold. Completed deletions await verification in the admin portal.",
  "essential.takedown_alerts": "A TAKE IT DOWN notice alert could not be delivered; the 48-hour clock is running in the admin portal.",
  "essential.known_content_recovery": "A child-safety match record or conversation preservation could not be completed; open the case queue in the admin portal.",
  "essential.media_recheck": "The re-check of stored media against the known-content lists keeps failing; read media_recheck_status_v1 and the case queue in the admin portal.",
};

async function defaultSend(message) {
  const { sendTransactionalEmail } = await import("./emailSender.js");
  return sendTransactionalEmail(message);
}

export function createMaintenanceOperatorAlert({ env = process.env, send = defaultSend, now = Date.now, log = logger } = {}) {
  const jobs = new Map();
  let routeMissingLogged = false;
  return {
    succeeded(job) { jobs.delete(job); },
    /** Never throws: the scheduler's own failure handling stays in charge. */
    async failed(job, code) {
      try {
        const at = now();
        const entry = jobs.get(job) || { failures: 0, since: at, nextAlertAt: 0 };
        entry.failures += 1;
        jobs.set(job, entry);
        if (entry.failures < SUSTAINED_FAILURES || at - entry.since < SUSTAINED_MS || at < entry.nextAlertAt) return { sent: false };
        const to = String(env.RORA_MAINTENANCE_ALERT_EMAIL || env.RORA_MEDIA_ALERT_EMAIL || "").trim();
        if (!to) {
          if (!routeMissingLogged) { routeMissingLogged = true; log.error?.({ context: "maintenance.attention" }, "Maintenance attention route not configured"); }
          return { sent: false };
        }
        // Throttle before sending, so a slow or failing provider is not retried every tick.
        entry.nextAlertAt = at + REPEAT_MS;
        const safeCode = /^[a-zA-Z0-9_]{1,80}$/.test(String(code || "")) ? code : "essential_job_failed";
        const result = await send({
          to,
          purpose: "maintenance_attention",
          subject: `Rora maintenance needs attention: ${job}`,
          text: [
            `The Rora maintenance job ${job} has failed ${entry.failures} times in a row since ${new Date(entry.since).toISOString()} (code ${safeCode}).`,
            JOB_HINT[job] || "Inspect essential_worker_state and the main Railway service logs for this job.",
            "Do not copy user data into a reply.",
          ].join("\n\n"),
        });
        if (result?.sent !== true) throw new Error("not accepted");
        return { sent: true };
      } catch {
        log.error?.({ context: "maintenance.attention", job }, "Maintenance attention delivery failed");
        return { sent: false };
      }
    },
  };
}


/** Post-purge notice through the same configured operator route. No subject data. */
export async function sendDeletionVerificationAlert({ count, env = process.env, send = defaultSend, log = logger } = {}) {
  if (!Number.isSafeInteger(count) || count < 1) return { sent: false };
  const to = String(env.RORA_MAINTENANCE_ALERT_EMAIL || env.RORA_MEDIA_ALERT_EMAIL || "").trim();
  if (!to) { log.error({ context: "deletion.verification" }, "Operator notification route not configured"); return { sent: false }; }
  try {
    const result = await send({ to, purpose: "maintenance_attention",
      subject: "Rora deletion verification needs attention",
      // REFINEMENT #2752: only exceptions reach the owner; a deletion waiting for a copy window is never announced.
      text: `${count} completed deletion(s) need attention: the automatic check found copies, or could not confirm that none remain (for example a legal hold or a check it could not read). Open Deletion requests in the admin portal to see the check's evidence and decide. Deletions only waiting for a copy window are not included. This notice contains no account details.` });
    if (result?.sent !== true) throw new Error("not accepted");
    return { sent: true };
  } catch { log.error({ context: "deletion.verification" }, "Operator notification delivery failed"); return { sent: false }; }
}
