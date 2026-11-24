/**
 * PS-LEGAL-API-041 `deployed_scheduling`: an essential maintenance job (the
 * account-deletion purge among them) that keeps failing reaches the operator
 * inbox. The REAL alert module with an injected sender and clock, and the REAL
 * scheduler with a fake lease. Nothing is sent anywhere.
 *
 *   npx vitest run tests/maintenanceOperatorAlert.test.mjs
 */
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: { rpc: vi.fn() } }));
vi.mock("../roraArch/services/accountDeletionService.js", () => ({ runDeletionSweep: vi.fn() }));
const { createMaintenanceOperatorAlert, SUSTAINED_MS, REPEAT_MS } = await import("../roraArch/services/maintenanceOperatorAlert.js");
const { startAccountLifecycleScheduler } = await import("../roraArch/services/accountLifecycleScheduler.js");

const MIN = 60_000;
function harness(env = { RORA_MAINTENANCE_ALERT_EMAIL: "ops@example.invalid" }) {
  let t = Date.parse("2026-10-30T10:00:00Z");
  const sent = [];
  const log = { error: vi.fn() };
  const alert = createMaintenanceOperatorAlert({ env, now: () => t, log, send: async (m) => { sent.push(m); return { sent: true }; } });
  return { alert, sent, log, advance: (ms) => { t += ms; } };
}

describe("the alert rule", () => {
  test("transient failures send nothing; three in a row over ten minutes send one message with the job and code only", async () => {
    const h = harness();
    await h.alert.failed("essential.account_deletion", "copy_review_required");
    h.advance(5 * MIN);
    await h.alert.failed("essential.account_deletion", "copy_review_required");
    await h.alert.failed("essential.account_deletion", "copy_review_required");
    expect(h.sent).toEqual([]); // three, but within ten minutes
    h.advance(SUSTAINED_MS);
    expect(await h.alert.failed("essential.account_deletion", "copy_review_required")).toEqual({ sent: true });
    expect(h.sent).toHaveLength(1);
    const [m] = h.sent;
    expect(m.to).toBe("ops@example.invalid");
    expect(m.purpose).toBe("maintenance_attention");
    expect(m.subject).toBe("Rora maintenance needs attention: essential.account_deletion");
    expect(m.text).toContain("failed 4 times in a row since 2026-10-30T10:00:00.000Z (code copy_review_required)");
    expect(m.text).toContain("verification in the admin portal");
    expect(m.text).not.toMatch(/user_id|request id|@example/);
  });

  test("one reminder every six hours while failing; a success resets the count", async () => {
    const h = harness();
    for (let i = 0; i < 3; i += 1) { await h.alert.failed("essential.held_texts", "essential_job_failed"); h.advance(6 * MIN); }
    expect(h.sent).toHaveLength(1);
    for (let i = 0; i < 10; i += 1) { h.advance(30 * MIN); await h.alert.failed("essential.held_texts", "essential_job_failed"); }
    expect(h.sent).toHaveLength(1); // five hours later, still one
    h.advance(REPEAT_MS);
    await h.alert.failed("essential.held_texts", "essential_job_failed");
    expect(h.sent).toHaveLength(2);
    h.alert.succeeded("essential.held_texts");
    h.advance(MIN);
    await h.alert.failed("essential.held_texts", "essential_job_failed");
    expect(h.sent).toHaveLength(2); // counting starts again
  });

  test("the media alert route is the fallback; with no route nothing throws and one error is logged", async () => {
    const media = harness({ RORA_MEDIA_ALERT_EMAIL: "media@example.invalid" });
    for (let i = 0; i < 3; i += 1) { await media.alert.failed("essential.account_deletion", "x"); media.advance(6 * MIN); }
    expect(media.sent[0].to).toBe("media@example.invalid");
    const none = harness({});
    for (let i = 0; i < 6; i += 1) { await none.alert.failed("essential.account_deletion", "x"); none.advance(6 * MIN); }
    expect(none.sent).toEqual([]);
    expect(none.log.error).toHaveBeenCalledTimes(1);
  });

  test("a failing or unaccepting provider never throws; an unsafe code is replaced", async () => {
    let t = 0; const log = { error: vi.fn() };
    const throwing = createMaintenanceOperatorAlert({ env: { RORA_MAINTENANCE_ALERT_EMAIL: "o@example.invalid" }, now: () => t, log, send: async () => { throw new Error("provider said 'x'"); } });
    for (let i = 0; i < 3; i += 1) { expect(await throwing.failed("essential.x", "c")).toEqual({ sent: false }); t += 6 * MIN; }
    expect(log.error).toHaveBeenCalledWith({ context: "maintenance.attention", job: "essential.x" }, "Maintenance attention delivery failed");
    const seen = [];
    const odd = createMaintenanceOperatorAlert({ env: { RORA_MAINTENANCE_ALERT_EMAIL: "o@example.invalid" }, now: () => t, log, send: async (m) => { seen.push(m); return { sent: false }; } });
    for (let i = 0; i < 3; i += 1) { await odd.failed("essential.x", "bad code; DROP"); t += 6 * MIN; }
    expect(seen[0].text).toContain("(code essential_job_failed)");
  });
});

describe("the scheduler calls it", () => {
  test("a failed job reports its name and code; a succeeded job resets", async () => {
    const attention = { failed: vi.fn(async () => ({ sent: false })), succeeded: vi.fn() };
    let fail = true;
    const lease = async (_n, p) => (p.p_action === "claim" ? { token: "00000000-0000-4000-8000-000000000000" } : {});
    const job = { name: "account_deletion", run: async () => { if (fail) throw Object.assign(new Error("x"), { code: "copy_review_required" }); return { purged: 1 }; } };
    const s = startAccountLifecycleScheduler({ enabled: true, intervalMs: 3_600_000, lease, jobs: [job], log: { info() {}, error() {} }, attention });
    try {
      await s.tick();
      await vi.waitFor(() => expect(attention.failed).toHaveBeenCalledWith("essential.account_deletion", "copy_review_required"));
      fail = false;
      await s.tick();
      expect(attention.succeeded).toHaveBeenCalledWith("essential.account_deletion");
    } finally { s.stop(); }
  });
});


test("leased/skipped due deletions keep failure and alert continuity across ticks", async () => {
  const h = harness();
  const lease = vi.fn(async (_n, p) => p.p_action === "claim" ? { token: "lease" } : {});
  let result = { due: 2, purged: 0, skipped: 2, failed: 0 };
  const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 3600000, lease,
    jobs: [{ name: "account_deletion", run: async () => result }], attention: h.alert, log: {info(){},error(){}} });
  try {
    await vi.waitFor(() => expect(lease.mock.calls.some(([,p]) => p.p_action === "failed")).toBe(true));
    h.advance(6 * MIN); await scheduler.tick();
    h.advance(6 * MIN); await scheduler.tick();
    expect(h.sent).toHaveLength(1);
    expect(lease.mock.calls.some(([,p]) => p.p_action === "succeeded")).toBe(false);
    result = { due: 2, purged: 2, skipped: 0, failed: 0 }; await scheduler.tick();
    expect(lease.mock.calls.some(([,p]) => p.p_action === "succeeded")).toBe(true);
  } finally { scheduler.stop(); }
});

// Round 2.2.6 S-05 (PS-LEGAL-API-DEL-ALERT): a deletion that completed but awaits the operator's verification keeps
// essential.account_deletion non-ok with its own code. It was announced once by the durable verification alert, so it
// sends no maintenance mail and does not reset a real failure streak; verification returns the job to ok.
test("review-waiting deletions keep the job failed (deletion_review_pending) without a repeat mail; verification clears it", async () => {
  const h = harness();
  const lease = vi.fn(async (_n, p) => p.p_action === "claim" ? { token: "lease" } : {});
  const warned = [], errors = [];
  let result = { due: 0, purged: 0, skipped: 0, failed: 0, pending: 0, awaitingReview: 2 };
  const scheduler = startAccountLifecycleScheduler({ enabled: true, intervalMs: 3600000, lease,
    jobs: [{ name: "account_deletion", run: async () => result }], attention: h.alert,
    log: { info() {}, error(fields) { errors.push(fields); }, warn(fields) { warned.push(fields); } } });
  try {
    await vi.waitFor(() => expect(lease.mock.calls.some(([,p]) => p.p_action === "failed")).toBe(true));
    for (let i = 0; i < 4; i += 1) { h.advance(6 * MIN); await scheduler.tick(); }
    const failed = lease.mock.calls.filter(([,p]) => p.p_action === "failed");
    expect(failed.length).toBeGreaterThanOrEqual(5);
    expect(failed.every(([,p]) => p.p_summary.code === "deletion_review_pending")).toBe(true);
    expect(lease.mock.calls.some(([,p]) => p.p_action === "succeeded")).toBe(false);
    expect(h.sent).toHaveLength(0);
    // REFINEMENT #2752: an open exception warns at most once a day, never every run.
    expect(warned).toHaveLength(1);
    expect(warned.every((w) => w.code === "deletion_review_pending")).toBe(true);
    expect(errors).toHaveLength(0); // an expected wait never reaches the error tracker
    // A stuck purge at the same time is the stronger state: cleanup pending, and it does alert after its streak.
    result = { due: 1, purged: 0, skipped: 1, failed: 0, pending: 1, awaitingReview: 2 };
    for (let i = 0; i < 3; i += 1) { h.advance(6 * MIN); await scheduler.tick(); }
    expect(lease.mock.calls.at(-1)[1].p_summary.code).toBe("essential_cleanup_pending");
    expect(h.sent).toHaveLength(1);
    expect(errors.length).toBeGreaterThan(0);
    // Verified and purged: the job is ok again.
    result = { due: 0, purged: 0, skipped: 0, failed: 0, pending: 0, awaitingReview: 0 }; await scheduler.tick();
    expect(lease.mock.calls.at(-1)[1].p_action).toBe("succeeded");
  } finally { scheduler.stop(); }
});

test("the sweep reports completed deletions awaiting verification to the scheduler (source)", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../roraArch/services/accountDeletionService.js", import.meta.url), "utf8");
  expect(src).toMatch(/summary\.awaitingReview = Number\(verification\.awaitingReview \|\| 0\)/);
});
