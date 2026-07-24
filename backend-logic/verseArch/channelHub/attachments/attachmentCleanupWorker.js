import { logger } from "../../../shared/logger.js";
import { attachmentModel } from "./attachmentModel.js";
import { privateAttachmentStorage } from "./privateAttachmentStorage.js";

export function isAttachmentCleanupEnabled() {
  return ["1", "true", "yes", "on"].includes(
    String(process.env.CHANNEL_HUB_ATTACHMENT_CLEANUP_ENABLED || "").trim().toLowerCase(),
  );
}

function failureCategory(error) {
  const code = String(error?.code || "");
  if (code === "PRIVATE_STORAGE_NOT_CONFIGURED") return "storage_not_configured";
  if (code === "PRIVATE_STORAGE_BUCKET_MISMATCH") return "storage_bucket_mismatch";
  return "storage_delete_failed";
}

export function createAttachmentCleanupWorker({
  model = attachmentModel,
  storage = privateAttachmentStorage,
  isEnabled = isAttachmentCleanupEnabled,
  batchSize = 100,
  leaseSeconds = 120,
} = {}) {
  let running = false;
  let drainWaiters = [];

  return Object.freeze({
    async tick() {
      if (!isEnabled()) return { enabled: false, claimed: 0, cleaned: 0, failed: 0 };
      if (running) return { enabled: true, skipped: "already_running", claimed: 0, cleaned: 0, failed: 0 };
      running = true;
      let claimed = [];
      let cleaned = 0;
      let failed = 0;
      try {
        claimed = await model.claimCleanupBatch({ limit: Math.min(100, batchSize), leaseSeconds });
        for (const candidate of claimed) {
          try {
            const authorization = await model.authorizeCleanup(candidate);
            if (authorization?.delete_allowed !== true) continue;
            await storage.remove({ bucket: candidate.bucket, objectKey: candidate.objectKey });
            await model.completeCleanup(candidate);
            cleaned += 1;
          } catch (error) {
            failed += 1;
            try {
              await model.retryCleanup({ ...candidate, category: failureCategory(error) });
            } catch { /* lease expiry provides another bounded retry path */ }
          }
        }
        return { enabled: true, claimed: claimed.length, cleaned, failed };
      } finally {
        running = false;
        const waiters = drainWaiters;
        drainWaiters = [];
        for (const resolve of waiters) resolve();
      }
    },
    isRunning() { return running; },
    drain() {
      if (!running) return Promise.resolve();
      return new Promise((resolve) => drainWaiters.push(resolve));
    },
  });
}

export const attachmentCleanupWorker = createAttachmentCleanupWorker();

export async function runAttachmentCleanupTick() {
  try {
    const result = await attachmentCleanupWorker.tick();
    if (result.enabled && (result.claimed > 0 || result.failed > 0)) {
      logger.info({
        context: "channel_hub.attachment_cleanup",
        claimed: result.claimed,
        cleaned: result.cleaned,
        failed: result.failed,
      }, "Channel Hub attachment cleanup completed");
    }
    return result;
  } catch (error) {
    logger.warn({ context: "channel_hub.attachment_cleanup", category: failureCategory(error) }, "Channel Hub attachment cleanup tick failed");
    throw error;
  }
}

export function drainAttachmentCleanupWorker() {
  return attachmentCleanupWorker.drain();
}

export const __test = Object.freeze({ failureCategory });
