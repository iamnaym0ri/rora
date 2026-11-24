// REFINEMENT List 03 part 4 (item 7): essential.account_deletion showed "failed" on /health.
// Live, 22 Nov (read-only): every deletion request is purged (7/7); the job's code since 7 Nov is
// deletion_review_pending because those 7 completed deletions await the operator's verification in the admin portal
// (account_deletion_verifications: state pending, completed, alerted). By design (PS-LEGAL-API-DEL-ALERT) that is not
// a healthy end state and the job's durable state stays failed with that code until each is verified. /health now
// says so truthfully, "awaiting_review", instead of "failed"; a real cleanup failure still reads "failed".
// Real: the scheduler and the worker observability registry. Faked: the lease RPC and the job.
import { expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("../roraArch/services/accountDeletionService.js", () => ({ runDeletionSweep: vi.fn() }));
const { startAccountLifecycleScheduler } = await import("../roraArch/services/accountLifecycleScheduler.js");
const { getPublicWorkerHealth } = await import("../verseArch/configCore/workerObservability.js");

test("review-pending deletions read awaiting_review on /health; the lease still records the failure code; verified reads ok", async () => {
  const lease = vi.fn(async (_n, p) => (p.p_action === "claim" ? { token: "lease" } : {}));
  let result = { due: 0, purged: 0, skipped: 0, failed: 0, pending: 0, awaitingReview: 7 };
  const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 3600000, lease,
    jobs: [{ name: "account_deletion", run: async () => result }], attention: { succeeded() {}, failed() {} },
    log: { info() {}, error() {}, warn() {} } });
  const status = () => getPublicWorkerHealth()["essential.account_deletion"]?.status;
  try {
    await vi.waitFor(() => expect(lease.mock.calls.some(([, p]) => p.p_action === "failed")).toBe(true));
    console.log("L03 health while 7 await review:", status());
    expect(status()).toBe("awaiting_review");
    expect(lease.mock.calls.at(-1)[1]).toMatchObject({ p_action: "failed", p_summary: { code: "deletion_review_pending" } });
    // A purge that is really stuck is still a failure.
    result = { due: 1, purged: 0, skipped: 0, failed: 1, pending: 1, awaitingReview: 7 };
    await scheduler.tick();
    expect(status()).toBe("failed");
    // Every completed deletion verified: ok.
    result = { due: 0, purged: 0, skipped: 0, failed: 0, pending: 0, awaitingReview: 0 };
    await scheduler.tick();
    expect(status()).toBe("ok");
  } finally { scheduler.stop(); }
});

// REFINEMENT #2752: an open exception warns at most once a day, never every run (it was ~5,000 warnings a day).
test("an open deletion exception warns once a day, not every run; the alerting path is not used", async () => {
  const lease = vi.fn(async (_n, p) => (p.p_action === "claim" ? { token: "lease" } : {}));
  const log = { info: vi.fn(), error: vi.fn(), warn: vi.fn() };
  const attention = { succeeded: vi.fn(), failed: vi.fn() };
  const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 3600000, lease, log, attention,
    jobs: [{ name: "account_deletion", run: async () => ({ due: 0, purged: 0, pending: 0, awaitingReview: 1 }) }] });
  try {
    await vi.waitFor(() => expect(log.warn).toHaveBeenCalledTimes(1));
    await scheduler.tick(); await scheduler.tick();
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.error).not.toHaveBeenCalled();
    expect(attention.failed).not.toHaveBeenCalled();
  } finally { scheduler.stop(); }
});
