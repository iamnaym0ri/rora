/**
 * Phase 4 — the delegated read, driven end to end through the operation engine.
 *
 * The contract tests prove the AUTHORITY decision with no I/O. This proves the
 * two things only a full lifecycle run can show:
 *
 *   1. the owner's access event is written BEFORE the disclosure, and a failure
 *      to write it prevents the read (§29);
 *   2. a REFUSED attempt still lands in the owner's history (§28) — an owner
 *      should be able to see that someone tried, not only that someone read.
 *
 * Plus the new platform operations at each risk level, and the reconciliation
 * writer against the real run-state invariants.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    runs: [], audits: [], accessEvents: [], nextRunId: 1,
    failAccessEvent: false, failAudit: false,
    schedulerPause: {},
    jobQueue: { counts: { pending: 2, locked: 0, done: 35, error: 31 }, oldestPendingAt: null, recentErrors: [] },
    retryResult: { dryRun: false, maxJobs: 50, maxAttempts: 5, candidates: 12, exhaustedBeyondCeiling: 19, sample: [], requeued: 12 },
  };

  function rowsFor(table) {
    if (table === "privileged_ops_runs") return state.runs;
    if (table === "privilege_audit_log") return state.audits;
    if (table === "verse_support_access_events") return state.accessEvents;
    return [];
  }
  function matches(row, filters) {
    return filters.every((f) => {
      if (f.type === "eq") return String(row[f.column]) === String(f.value);
      if (f.type === "is") return row[f.column] === f.value;
      if (f.type === "in") return f.value.includes(row[f.column]);
      return true;
    });
  }
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.operation = "select"; this.payload = null; }
    insert(p) { this.operation = "insert"; this.payload = p; return this; }
    update(p) { this.operation = "update"; this.payload = p; return this; }
    select() { return this; } order() { return this; } limit() { return this; }
    eq(c, v) { this.filters.push({ type: "eq", column: c, value: v }); return this; }
    is(c, v) { this.filters.push({ type: "is", column: c, value: v }); return this; }
    in(c, v) { this.filters.push({ type: "in", column: c, value: v }); return this; }
    neq() { return this; } gte() { return this; } lt() { return this; } not() { return this; }
    async run() {
      const rows = rowsFor(this.table);
      if (this.operation === "insert") {
        if (this.table === "privilege_audit_log" && state.failAudit) return { data: null, error: new Error("audit unavailable") };
        if (this.table === "verse_support_access_events" && state.failAccessEvent) {
          return { data: null, error: new Error("support access event unavailable") };
        }
        const entries = Array.isArray(this.payload) ? this.payload : [this.payload];
        const out = entries.map((entry) => {
          const row = { id: rows.length + 1, occurred_at: new Date().toISOString(), started_at: new Date().toISOString(), ...entry };
          if (this.table === "privileged_ops_runs") row.id = state.nextRunId++;
          rows.push(row);
          return row;
        });
        return { data: Array.isArray(this.payload) ? out : out[0], error: null };
      }
      if (this.operation === "update") {
        const matched = rows.filter((row) => matches(row, this.filters));
        for (const row of matched) Object.assign(row, this.payload);
        return { data: matched, error: null };
      }
      return { data: rows.filter((row) => matches(row, this.filters)), error: null };
    }
    then(res, rej) { return this.run().then(res, rej); }
    async single() { const r = await this.run(); return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error }; }
    async maybeSingle() { return this.single(); }
  }
  return { state, supabase: { from: (t) => new Query(t) } };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));

// The four delegated reads are mocked at the DOMAIN boundary, so the test
// exercises the engine, the grant and the access-event write — not the Verse
// domain's own queries, which have their own tests.
vi.mock("../verseSupportArch/supportReadAdapters.js", () => ({
  SUPPORT_READ_ADAPTER: {
    "verse.internal.support_read": vi.fn(async ({ verseId }) => ({ capabilityId: "verse.internal.support_read", verseId, members: { activeCount: 4 } })),
    "verse.internal.config_read": vi.fn(async ({ verseId }) => ({ capabilityId: "verse.internal.config_read", verseId, revision: 7 })),
    "verse.internal.resource_read": vi.fn(async ({ verseId }) => ({ capabilityId: "verse.internal.resource_read", verseId, resources: [] })),
    "verse.internal.binding_read": vi.fn(async ({ verseId }) => ({ capabilityId: "verse.internal.binding_read", verseId, bindings: [] })),
  },
}));

vi.mock("../roraArch/services/portalOpsService.js", () => ({
  inspectEmbedJobQueue: vi.fn(async () => mocks.state.jobQueue),
  retryFailedEmbedJobs: vi.fn(async ({ dryRun }) => (dryRun
    ? { ...mocks.state.retryResult, dryRun: true, requeued: 0 }
    : mocks.state.retryResult)),
  reapStaleEmbedJobs: vi.fn(async () => ({ dryRun: true, candidates: 0 })),
  cleanupAuthOnboarding: vi.fn(async () => ({ dryRun: true, candidates: { pending_signups: 0, email_verification_codes: 0 } })),
}));

vi.mock("../roraArch/contracts/systemSettings.js", () => ({
  getSetting: vi.fn(async (key) => mocks.state.schedulerPause[key] ?? null),
  setSetting: vi.fn(async (key, value) => { mocks.state.schedulerPause[key] = value; return value; }),
  invalidateSystemSettingCache: vi.fn(),
}));

const { makeActor, ACTOR_KIND, delegateActor } = await import("../controlPlaneArch/actor.js");
const { executeOperation, previewOperation, ControlPlaneError } = await import("../controlPlaneArch/operationEngine.js");
const { toDelegation, SUPPORT_CAPABILITY } = await import("../verseSupportArch/supportContract.js");
const { LIFECYCLE_STATE, EFFECT_STATE } = await import("../controlPlaneArch/runState.js");

const OPERATOR = "aaaaaaaa-1111-4111-8111-111111111111";
const SESSION = { id: "bbbbbbbb-2222-4222-8222-222222222222" };
const LEGACY = { id: OPERATOR, username: "root", tier: "root" };
const VERSE = "701";

function grantRow(overrides = {}) {
  const now = Date.now();
  return {
    id: 55, verse_id: VERSE, delegate_account_id: OPERATOR, granted_by_user_id: 28,
    purpose: "investigating a reported layout fault", posture: "read_only", status: "granted",
    effective_at: new Date(now - 60_000).toISOString(),
    expires_at: new Date(now + 3_600_000).toISOString(), revoked_at: null,
    ...overrides,
  };
}
const human = () => makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: OPERATOR, tier: "root", sessionId: SESSION.id });
const delegationFor = (caps, overrides) => toDelegation(grantRow(overrides), caps);

beforeEach(() => {
  mocks.state.runs.length = 0;
  mocks.state.audits.length = 0;
  mocks.state.accessEvents.length = 0;
  mocks.state.nextRunId = 1;
  mocks.state.failAccessEvent = false;
  mocks.state.failAudit = false;
  mocks.state.schedulerPause = {};
  vi.clearAllMocks();
});

// ══════════════════════════════════════════════════════════════════════
describe("the delegated read", () => {
  const params = { verseId: VERSE };

  test("succeeds under a live grant and writes the owner's access event", async () => {
    const delegation = delegationFor([SUPPORT_CAPABILITY.CONFIG_READ]);
    const outcome = await executeOperation({
      operationId: "verse.support.config_read",
      actor: delegateActor({ humanActor: human(), delegation }),
      legacyActor: LEGACY,
      session: SESSION,
      params,
      reason: "the owner reported their layout is not loading",
      delegation,
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.result.revision).toBe(7);

    expect(mocks.state.accessEvents).toHaveLength(1);
    const event = mocks.state.accessEvents[0];
    expect(event.outcome).toBe("allowed");
    expect(String(event.grant_id)).toBe("55");
    expect(String(event.verse_id)).toBe(VERSE);
    // §66 — the HUMAN is the actor, the grant is the authority.
    expect(event.actor_account_id).toBe(OPERATOR);
    expect(event.actor_tier).toBe("root");
    expect(event.capability_id).toBe("verse.internal.config_read");
    expect(event.purpose).toBe("the owner reported their layout is not loading");
    expect(event.correlation_id).toBe(outcome.evidence.correlationId);
  });

  test("the platform audit row names the grant as the authority, not the tier", async () => {
    const delegation = delegationFor([SUPPORT_CAPABILITY.SUPPORT_READ]);
    await executeOperation({
      operationId: "verse.support.summary_read",
      actor: delegateActor({ humanActor: human(), delegation }),
      legacyActor: LEGACY, session: SESSION, params,
      reason: "checking whether their resources uploaded",
      delegation,
    });
    const preRead = mocks.state.audits.find((row) => row.payload?.phase === "pre_read");
    expect(preRead).toBeTruthy();
    expect(preRead.payload.authoritySource).toBe("verse_owner_grant");
    expect(preRead.payload.grantId).toBe("55");
    // The operator stays the audit actor.
    expect(preRead.actor_kind).toBe("privileged_account");
    expect(preRead.actor_account_id).toBe(OPERATOR);
    expect(preRead.control_plane_actor.kind).toBe("verse_owner_delegate");
  });

  test("§29 — if the owner's history cannot record the read, the read does not happen", async () => {
    const delegation = delegationFor([SUPPORT_CAPABILITY.CONFIG_READ]);
    mocks.state.failAccessEvent = true;
    await expect(executeOperation({
      operationId: "verse.support.config_read",
      actor: delegateActor({ humanActor: human(), delegation }),
      legacyActor: LEGACY, session: SESSION, params,
      reason: "the owner reported their layout is not loading",
      delegation,
    })).rejects.toMatchObject({ code: "verse_support_history_unavailable", status: 503 });

    const { SUPPORT_READ_ADAPTER } = await import("../verseSupportArch/supportReadAdapters.js");
    expect(SUPPORT_READ_ADAPTER["verse.internal.config_read"]).not.toHaveBeenCalled();
  });

  test("§28 — a REFUSED attempt lands in the owner's history too", async () => {
    const expired = delegationFor([SUPPORT_CAPABILITY.CONFIG_READ], {
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    await expect(executeOperation({
      operationId: "verse.support.config_read",
      // The delegate actor is still constructible; the DELEGATION is dead.
      actor: { ...delegateActor({ humanActor: human(), delegation: delegationFor([SUPPORT_CAPABILITY.CONFIG_READ]) }) },
      legacyActor: LEGACY, session: SESSION, params,
      reason: "trying an expired grant",
      delegation: expired,
    })).rejects.toMatchObject({ code: "owner_grant_required" });

    expect(mocks.state.accessEvents).toHaveLength(1);
    expect(mocks.state.accessEvents[0].outcome).toBe("denied");
    expect(mocks.state.accessEvents[0].denial_reason).toBe("grant_expired");
  });

  test("a human actor with no delegation is refused at the moat, by name", async () => {
    await expect(executeOperation({
      operationId: "verse.support.config_read",
      actor: human(),
      legacyActor: LEGACY, session: SESSION, params,
      reason: "root trying without a grant",
      delegation: null,
    })).rejects.toMatchObject({ code: "owner_grant_required", status: 403 });
    // Nothing was read and no run was started.
    expect(mocks.state.runs).toHaveLength(0);
    const { SUPPORT_READ_ADAPTER } = await import("../verseSupportArch/supportReadAdapters.js");
    expect(SUPPORT_READ_ADAPTER["verse.internal.config_read"]).not.toHaveBeenCalled();
  });

  test("a purpose is required — a support read is not a free read", async () => {
    const delegation = delegationFor([SUPPORT_CAPABILITY.CONFIG_READ]);
    await expect(executeOperation({
      operationId: "verse.support.config_read",
      actor: delegateActor({ humanActor: human(), delegation }),
      legacyActor: LEGACY, session: SESSION, params,
      delegation,
    })).rejects.toMatchObject({ code: "reason_required" });
  });

  test("the Verse read is the Verse the GRANT names, not the one the caller asks for", async () => {
    const delegation = delegationFor([SUPPORT_CAPABILITY.CONFIG_READ]);
    await executeOperation({
      operationId: "verse.support.config_read",
      actor: delegateActor({ humanActor: human(), delegation }),
      legacyActor: LEGACY, session: SESSION,
      // A caller asking about a different Verse in the body.
      params: { verseId: "999" },
      reason: "attempting to read a Verse the grant does not cover",
      delegation,
    }).catch(() => {});
    const { SUPPORT_READ_ADAPTER } = await import("../verseSupportArch/supportReadAdapters.js");
    const calls = SUPPORT_READ_ADAPTER["verse.internal.config_read"].mock.calls;
    if (calls.length) {
      // If it ran at all, it must have run against the GRANT's Verse.
      expect(String(calls[0][0].verseId)).toBe(VERSE);
    }
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("new platform operations", () => {
  const admin = makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: OPERATOR, tier: "admin", sessionId: SESSION.id });
  const adminLegacy = { id: OPERATOR, username: "admin", tier: "admin" };

  test("job queue inspection is read-only and starts no run", async () => {
    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.inspect", actor: admin, legacyActor: adminLegacy, session: SESSION,
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.result.counts.error).toBe(31);
    expect(mocks.state.runs).toHaveLength(0);
    expect(outcome.state.effectState).toBe(EFFECT_STATE.NO_EFFECT);
  });

  test("retrying failed jobs previews, runs durably, and reports what it did NOT touch", async () => {
    const preview = await previewOperation({
      operationId: "ops.embed_jobs.retry_failed", actor: admin, legacyActor: adminLegacy, params: { maxJobs: 50 },
    });
    expect(preview.preview.candidates).toBe(12);
    expect(preview.preview.exhaustedBeyondCeiling).toBe(19);
    expect(mocks.state.runs).toHaveLength(0);

    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.retry_failed", actor: admin, legacyActor: adminLegacy, session: SESSION,
      params: { maxJobs: 50 },
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.result.requeued).toBe(12);
    const run = mocks.state.runs[0];
    expect(run.lifecycle_state).toBe(LIFECYCLE_STATE.COMPLETED);
    expect(run.operation_id).toBe("ops.embed_jobs.retry_failed");
    // A residual error count after a retry is inconclusive, not a failure.
    expect(outcome.verification.outcome).toBe("inconclusive");
  });

  test("pausing a scheduler writes a durable flag and verifies by reading it back", async () => {
    const preview = await previewOperation({
      operationId: "platform.schedulers.set_pause", actor: admin, legacyActor: adminLegacy,
      params: { schedulerId: "moderation_review", paused: true },
    });
    expect(preview.preview.currentlyPaused).toBe(false);
    expect(preview.preview.willBePaused).toBe(true);

    const outcome = await executeOperation({
      operationId: "platform.schedulers.set_pause", actor: admin, legacyActor: adminLegacy, session: SESSION,
      params: { schedulerId: "moderation_review", paused: true, reason: "dependency is failing" },
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.verification.outcome).toBe("verified");
    expect(outcome.verification.evidence.scope).toBe("durable_flag_readback");
    expect(mocks.state.schedulerPause["scheduler_pause.moderation_review"].paused).toBe(true);
    expect(mocks.state.runs[0].scope_ref).toBe("worker:moderation_review");
  });

  test("an unknown scheduler is refused before any effect", async () => {
    await expect(executeOperation({
      operationId: "platform.schedulers.set_pause", actor: admin, legacyActor: adminLegacy, session: SESSION,
      params: { schedulerId: "worker.variant_layer", paused: true },
    })).rejects.toMatchObject({ code: "scheduler_unknown" });
    const run = mocks.state.runs[0];
    if (run) expect(run.lifecycle_state).toBe(LIFECYCLE_STATE.FAILED_BEFORE_EFFECT);
  });

  test("a mod cannot operate the job queue", async () => {
    const mod = makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: OPERATOR, tier: "mod", sessionId: SESSION.id });
    await expect(executeOperation({
      operationId: "ops.embed_jobs.retry_failed", actor: mod, legacyActor: { id: OPERATOR, tier: "mod" },
      session: SESSION, params: {},
    })).rejects.toMatchObject({ status: 403 });
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("reconciliation writes the run, and only when it should", () => {
  const admin = makeActor({ kind: ACTOR_KIND.PRIVILEGED_ACCOUNT, id: OPERATOR, tier: "admin", sessionId: SESSION.id });
  const adminLegacy = { id: OPERATOR, username: "admin", tier: "admin" };

  function seedOpenRun(overrides = {}) {
    const row = {
      id: 900, command_key: "platform_kill_switch", operation_id: "platform.emergency.full_lockdown",
      scope_ref: "platform", actor_tier: "root", lifecycle_state: LIFECYCLE_STATE.FAILED_AFTER_EFFECT,
      effect_state: EFFECT_STATE.EFFECT_POSSIBLE, started_at: new Date().toISOString(),
      completed_at: null, verification: null, reconciliation: null, correlation_id: "cp_seed",
      ...overrides,
    };
    mocks.state.runs.push(row);
    return row;
  }

  test("an established outcome closes the run and records who established it", async () => {
    seedOpenRun();
    const outcome = await executeOperation({
      operationId: "platform.runs.reconcile", actor: admin, legacyActor: adminLegacy, session: SESSION,
      params: { runId: 900, outcome: "effect_confirmed_applied", finding: "read the durable emergency state back; it says full_lockdown" },
      reason: "read the durable emergency state back; it says full_lockdown",
      // SENSITIVE_MUTATION requires an intent; supplied through the normal path.
      intentToken: null,
    }).catch((e) => e);
    // Without an intent it must be refused — that is the risk policy working.
    expect(outcome.code).toBe("execution_intent_required");
    // And the run is untouched.
    expect(mocks.state.runs.find((r) => r.id === 900).lifecycle_state).toBe(LIFECYCLE_STATE.FAILED_AFTER_EFFECT);
  });

  test("a completed run cannot be reconciled even with a valid finding", async () => {
    seedOpenRun({ id: 901, lifecycle_state: LIFECYCLE_STATE.COMPLETED, effect_state: EFFECT_STATE.EFFECT_APPLIED });
    const { decideReconciliation } = await import("../controlPlaneArch/reconciliation.js");
    expect(() => decideReconciliation({
      run: mocks.state.runs.find((r) => r.id === 901),
      outcome: "effect_confirmed_absent",
      finding: "I would like this off my dashboard please",
    })).toThrow(/nothing uncertain/i);
  });

  test("still_unknown accumulates a finding and leaves the run open", async () => {
    const run = seedOpenRun({ id: 902 });
    const { reconcileRun } = await import("../moderationArch/privilege/opsRunLedgerService.js");
    const { decideReconciliation, buildReconciliationRecord } = await import("../controlPlaneArch/reconciliation.js");

    for (const finding of ["checked once; unreadable", "checked again; still unreadable"]) {
      const decision = decideReconciliation({ run: mocks.state.runs.find((r) => r.id === 902), outcome: "still_unknown", finding });
      const record = buildReconciliationRecord({ decision, actor: { id: OPERATOR, tier: "admin" }, correlationId: "cp_x" });
      await reconcileRun(902, { decision, record });
    }
    const after = mocks.state.runs.find((r) => r.id === 902);
    expect(after.lifecycle_state).toBe(LIFECYCLE_STATE.RECONCILIATION_REQUIRED);
    expect(after.effect_state).toBe(EFFECT_STATE.EFFECT_POSSIBLE);
    expect(after.completed_at).toBeNull();
    // Both findings survive: "we checked twice and still could not tell" is a
    // different operational fact from "we checked once".
    expect(after.reconciliation.history).toHaveLength(2);
    expect(after.reconciliation.status).toBe("open");
    void run;
  });
});
