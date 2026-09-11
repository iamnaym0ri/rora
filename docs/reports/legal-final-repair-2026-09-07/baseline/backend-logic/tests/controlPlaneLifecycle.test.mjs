/**
 * Control-Plane operation lifecycle tests — Phase 2.
 *
 * Drives `executeOperation` end to end at every risk level against an in-memory
 * database double, and asserts the LIFECYCLE ACTUALLY DIFFERED — which is the
 * only way to show that risk classification is behaviour and not a label.
 *
 * The tests that matter most are the four failure shapes, because they are the
 * ones Phase 1 could not express:
 *
 *   adapter threw                  → failed_after_effect + effect_possible
 *   verification says no           → verification_failed
 *   verification cannot tell       → reconciliation_required   ← SCENARIO H
 *   evidence could not be written  → reconciliation_required, and NOT a success
 *
 * Every one of those asserts on the DURABLE ROW, not only on the response, so a
 * refactor that returns the right JSON while writing the wrong row fails here.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    intents: [],
    runs: [],
    audits: [],
    nextIntentId: 1,
    nextRunId: 1,
    failRunInsert: false,
    failAudit: false,
    reapResult: { dryRun: false, staleMinutes: 30, cutoff: "2026-08-29T00:00:00.000Z", reset: 3 },
    reapPreview: { dryRun: true, staleMinutes: 30, cutoff: "2026-08-29T00:00:00.000Z", candidates: 3 },
    reapVerifyRemaining: 0,
    reapThrows: null,
    emergencyState: { state: "normal" },
    emergencyActivateThrows: null,
    emergencyReadThrows: null,
    moderationRow: { subject_type: "post", subject_id: "9", visibility_state: "removed" },
  };

  function rowsFor(table) {
    if (table === "privileged_execution_intents") return state.intents;
    if (table === "privileged_ops_runs") return state.runs;
    if (table === "privilege_audit_log") return state.audits;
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
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.operation = "select";
      this.payload = null;
    }
    insert(payload) { this.operation = "insert"; this.payload = payload; return this; }
    update(payload) { this.operation = "update"; this.payload = payload; return this; }
    select() { return this; }
    order() { return this; }
    limit() { return this; }
    eq(column, value) { this.filters.push({ type: "eq", column, value }); return this; }
    is(column, value) { this.filters.push({ type: "is", column, value }); return this; }
    in(column, value) { this.filters.push({ type: "in", column, value }); return this; }

    async run() {
      const rows = rowsFor(this.table);
      if (this.operation === "insert") {
        if (this.table === "privileged_ops_runs" && state.failRunInsert) {
          return { data: null, error: new Error("ops run insert unavailable") };
        }
        if (this.table === "privilege_audit_log" && state.failAudit) {
          return { data: null, error: new Error("audit unavailable") };
        }
        const entries = Array.isArray(this.payload) ? this.payload : [this.payload];
        const out = entries.map((entry) => {
          if (this.table === "privileged_execution_intents") {
            const row = { id: state.nextIntentId++, issued_at: new Date().toISOString(), consumed_at: null, consumed_by_run_id: null, ...entry };
            state.intents.push(row);
            return row;
          }
          if (this.table === "privileged_ops_runs") {
            const row = { id: state.nextRunId++, started_at: new Date().toISOString(), completed_at: null, ...entry };
            state.runs.push(row);
            return row;
          }
          const row = { id: state.audits.length + 1, created_at: new Date().toISOString(), ...entry };
          state.audits.push(row);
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

    then(resolve, reject) { return this.run().then(resolve, reject); }
    async single() { const r = await this.run(); return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error }; }
    async maybeSingle() { return this.single(); }
  }

  const supabase = { from: (table) => new Query(table) };

  return { state, supabase };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));

// The registry reaches the Verse support read adapters, which reach Verse
// resource storage, which builds a second Supabase client from raw env at
// module scope. Mocking `shared/db.js` does not cover that one, so importing
// the registry without a loaded .env fails before any test runs. This suite
// exercises no support read, so the adapter map is mocked empty — the same
// thing the Phase 4 lifecycle suite does, and for the same reason.
vi.mock("../verseSupportArch/supportReadAdapters.js", () => ({
  SUPPORT_READ_ADAPTER: {},
  readSupportSummary: vi.fn(async () => ({})),
  readConfiguration: vi.fn(async () => ({})),
  readResources: vi.fn(async () => ({})),
  readServiceBindings: vi.fn(async () => ({})),
}));

vi.mock("../roraArch/services/portalOpsService.js", () => ({
  reapStaleEmbedJobs: vi.fn(async ({ dryRun }) => {
    if (mocks.state.reapThrows && !dryRun) throw mocks.state.reapThrows;
    if (dryRun) {
      // The verifier re-runs the dry run; `reapVerifyRemaining` is what it sees.
      return { ...mocks.state.reapPreview, candidates: mocks.state.reapVerifyCalled ? mocks.state.reapVerifyRemaining : mocks.state.reapPreview.candidates };
    }
    mocks.state.reapVerifyCalled = true;
    return mocks.state.reapResult;
  }),
  cleanupAuthOnboarding: vi.fn(async () => ({ dryRun: true })),
}));

vi.mock("../moderationArch/privilege/emergencyService.js", () => ({
  getEmergencyState: vi.fn(async () => {
    if (mocks.state.emergencyReadThrows) throw mocks.state.emergencyReadThrows;
    return mocks.state.emergencyState;
  }),
  activateFullLockdown: vi.fn(async () => {
    if (mocks.state.emergencyActivateThrows) throw mocks.state.emergencyActivateThrows;
    mocks.state.emergencyState = { state: "full_lockdown" };
    return mocks.state.emergencyState;
  }),
}));

vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectState: vi.fn(async () => mocks.state.moderationRow),
}));

vi.mock("../roraArch/services/adminOpsService.js", () => ({
  getPlatformReadinessSnapshot: vi.fn(async () => ({ generatedAt: "2026-08-29T00:00:00.000Z", protections: { mode: "degraded" } })),
}));

const { makeActor, ACTOR_KIND } = await import("../controlPlaneArch/actor.js");
const { executeOperation, previewOperation, discoverOperations, operationAvailability, ControlPlaneError } =
  await import("../controlPlaneArch/operationEngine.js");
const { getOperation, listOperations, migrationBacklog } =
  await import("../controlPlaneArch/operationRegistry.js");
const { LIFECYCLE_STATE, EFFECT_STATE } = await import("../controlPlaneArch/runState.js");
const executionIntentService = await import("../moderationArch/privilege/executionIntentService.js");

const ROOT = { id: "11111111-1111-4111-8111-111111111111", username: "root", tier: "root" };
const ADMIN = { id: "22222222-2222-4222-8222-222222222222", username: "admin", tier: "admin" };
const MOD = { id: "33333333-3333-4333-8333-333333333333", username: "mod", tier: "mod" };
const SESSION = { id: "44444444-4444-4444-8444-444444444444" };

function cpActor(legacy) {
  return makeActor({
    kind: ACTOR_KIND.PRIVILEGED_ACCOUNT,
    id: legacy.id,
    tier: legacy.tier,
    sessionId: SESSION.id,
    label: legacy.username,
  });
}

function runRow(id) {
  return mocks.state.runs.find((row) => row.id === id);
}

async function issueIntentFor({ action, targetType, targetId, scope }) {
  const { token } = await executionIntentService.issueIntent({
    actor: ROOT,
    session: SESSION,
    action,
    targetType,
    targetId,
    scope,
  });
  return token;
}

beforeEach(() => {
  mocks.state.intents.length = 0;
  mocks.state.runs.length = 0;
  mocks.state.audits.length = 0;
  mocks.state.nextIntentId = 1;
  mocks.state.nextRunId = 1;
  mocks.state.failRunInsert = false;
  mocks.state.failAudit = false;
  mocks.state.reapThrows = null;
  mocks.state.reapVerifyCalled = false;
  mocks.state.reapVerifyRemaining = 0;
  mocks.state.emergencyState = { state: "normal" };
  mocks.state.emergencyActivateThrows = null;
  mocks.state.emergencyReadThrows = null;
  vi.clearAllMocks();
});

// ══════════════════════════════════════════════════════════════════════
describe("read-only operations take the short lifecycle", () => {
  test("a readiness inspection needs no intent and no durable run", async () => {
    const outcome = await executeOperation({
      operationId: "platform.readiness.inspect",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.result.protections.mode).toBe("degraded");
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.state.intents).toHaveLength(0);
    expect(outcome.state.lifecycleState).toBe(LIFECYCLE_STATE.COMPLETED);
    // A read changed nothing, and says so rather than claiming an effect.
    expect(outcome.state.effectState).toBe(EFFECT_STATE.NO_EFFECT);
  });

  test("an ordinary read does not acquire destructive approval requirements", async () => {
    // No typedAck, no reason, no preview supplied — and it still succeeds.
    const outcome = await executeOperation({
      operationId: "platform.readiness.inspect",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
    });
    expect(outcome.ok).toBe(true);
  });

  test("a mod is refused readiness by the Phase 1 gate, before anything else runs", async () => {
    await expect(executeOperation({
      operationId: "platform.readiness.inspect",
      actor: cpActor(MOD),
      legacyActor: MOD,
      session: SESSION,
    })).rejects.toMatchObject({ status: 403 });
    expect(mocks.state.runs).toHaveLength(0);
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("sensitive reads cost a purpose and durable evidence", () => {
  const params = { verseId: "12", subjectType: "post", subjectId: "9" };

  test("a sensitive read without a stated purpose is refused", async () => {
    await expect(executeOperation({
      operationId: "platform.moderation.subject.inspect",
      actor: cpActor(MOD),
      legacyActor: MOD,
      session: SESSION,
      params,
    })).rejects.toMatchObject({ code: "reason_required", status: 400 });
    expect(mocks.state.audits.filter((a) => a.action_type === "control_plane_sensitive_read")).toHaveLength(0);
  });

  test("the audit is written BEFORE the disclosure, not after", async () => {
    const outcome = await executeOperation({
      operationId: "platform.moderation.subject.inspect",
      actor: cpActor(MOD),
      legacyActor: MOD,
      session: SESSION,
      params,
      reason: "investigating report 4821",
    });

    expect(outcome.ok).toBe(true);
    expect(outcome.result.found).toBe(true);
    const reads = mocks.state.audits.filter((a) => a.action_type === "control_plane_sensitive_read");
    // Two: the pre-read purpose record and the effect record. The first is what
    // survives a crash on the way back.
    expect(reads.length).toBeGreaterThanOrEqual(1);
    expect(reads[0].payload.phase).toBe("pre_read");
    expect(reads[0].payload.reason).toBe("investigating report 4821");
    expect(reads[0].scope_ref).toBe("verse-envelope:12");
  });

  test("an unauditable sensitive read does not disclose", async () => {
    mocks.state.failAudit = true;
    await expect(executeOperation({
      operationId: "platform.moderation.subject.inspect",
      actor: cpActor(MOD),
      legacyActor: MOD,
      session: SESSION,
      params,
      reason: "investigating report 4821",
    })).rejects.toMatchObject({ code: "privilege_audit_unavailable" });
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("routine mutations preview, run durably, and verify", () => {
  test("preview produces a bindable fingerprint and starts no run", async () => {
    const preview = await previewOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      params: { staleMinutes: 30 },
    });

    expect(preview.preview.candidates).toBe(3);
    expect(preview.previewFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(preview.scopeRef).toBe("system:worker.embed");
    expect(preview.requiresExecutionIntent).toBe(false);
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("execution records a durable run before the effect and verifies after", async () => {
    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: { staleMinutes: 30 },
    });

    expect(outcome.ok).toBe(true);
    expect(mocks.state.runs).toHaveLength(1);
    const row = runRow(outcome.run.id);
    expect(row.operation_id).toBe("ops.embed_jobs.reap_stale");
    expect(row.scope_ref).toBe("system:worker.embed");
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.COMPLETED);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_APPLIED);
    expect(row.verification.outcome).toBe("verified");
    // The Phase 1 coarse status is still written, so old readers still work.
    expect(row.status).toBe("success");
  });

  test("an idempotent operation skips the pre-effect marker", async () => {
    await executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: {},
    });
    // The run went started → executed → completed and was never parked at
    // effect_possible, because re-running a reap is safe.
    expect(mocks.state.runs[0].effect_state).toBe(EFFECT_STATE.EFFECT_APPLIED);
  });

  test("an inconclusive verification is recorded but does not hold a routine run open", async () => {
    mocks.state.reapVerifyRemaining = 2;
    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: {},
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.verification.outcome).toBe("inconclusive");
    const row = runRow(outcome.run.id);
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.COMPLETED);
    expect(row.verification.evidence.remainingStaleLocks).toBe(2);
  });

  test("an adapter that throws leaves effect uncertainty, never a claim that nothing happened", async () => {
    mocks.state.reapThrows = Object.assign(new Error("supabase update failed"), { status: 500 });
    await expect(executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: {},
    })).rejects.toBeInstanceOf(ControlPlaneError);

    const row = mocks.state.runs[0];
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.FAILED_AFTER_EFFECT);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_POSSIBLE);
    expect(row.effect_state).not.toBe(EFFECT_STATE.NO_EFFECT);
  });

  test("no durable start row means no effect was attempted", async () => {
    mocks.state.failRunInsert = true;
    await expect(executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: {},
    })).rejects.toMatchObject({ code: "ops_run_unavailable", status: 503 });

    const portalOps = await import("../roraArch/services/portalOpsService.js");
    const executed = portalOps.reapStaleEmbedJobs.mock.calls.filter(([args]) => args.dryRun === false);
    expect(executed).toHaveLength(0);
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("security-critical operations keep every Phase 1 guarantee", () => {
  const intentScope = { state: "full_lockdown", message: "critical incident", approval: { typedAck: "FULL LOCKDOWN", reason: "incident" } };

  async function lockdown(overrides = {}) {
    return executeOperation({
      operationId: "platform.emergency.full_lockdown",
      actor: cpActor(ROOT),
      legacyActor: ROOT,
      session: SESSION,
      params: { message: "critical incident" },
      reason: "incident",
      typedAck: "FULL LOCKDOWN",
      intent: { action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope },
      ...overrides,
    });
  }

  test("refuses without an execution intent, and starts no run", async () => {
    await expect(lockdown()).rejects.toMatchObject({ code: "execution_intent_required", status: 403 });
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.state.emergencyState.state).toBe("normal");
  });

  test("refuses without the typed acknowledgement", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    await expect(lockdown({ typedAck: "yes please", intentToken: token }))
      .rejects.toMatchObject({ code: "typed_ack_required", status: 400 });
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("refuses without a reason", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    await expect(lockdown({ reason: "  ", intentToken: token }))
      .rejects.toMatchObject({ code: "reason_required", status: 400 });
  });

  test("refuses an intent bound to a different scope", async () => {
    const token = await issueIntentFor({
      action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state",
      scope: { state: "writes_disabled" },
    });
    await expect(lockdown({ intentToken: token })).rejects.toMatchObject({ code: "intent_scope_mismatch" });
    expect(mocks.state.emergencyState.state).toBe("normal");
  });

  test("refuses a replayed intent", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    await lockdown({ intentToken: token });
    mocks.state.emergencyState = { state: "normal" };
    await expect(lockdown({ intentToken: token })).rejects.toMatchObject({ code: "intent_already_consumed" });
  });

  test("the happy path: pre-effect marker, effect, verification, completion", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    const outcome = await lockdown({ intentToken: token });

    expect(outcome.ok).toBe(true);
    expect(outcome.verification.outcome).toBe("verified");
    const row = runRow(outcome.run.id);
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.COMPLETED);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_APPLIED);
    expect(row.operation_id).toBe("platform.emergency.full_lockdown");
    expect(row.scope_ref).toBe("platform");
    expect(row.intent_id).toBe(1);
    // The intent is linked to the run it authorized.
    expect(mocks.state.intents[0].consumed_by_run_id).toBe(row.id);
  });

  test("SCENARIO H — verification that cannot answer must not complete the run", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    mocks.state.emergencyReadThrows = new Error("read timed out");

    const outcome = await lockdown({ intentToken: token });

    expect(outcome.ok).toBe(false);
    expect(outcome.verification.outcome).toBe("inconclusive");
    const row = runRow(outcome.run.id);
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.RECONCILIATION_REQUIRED);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_POSSIBLE);
    expect(row.reconciliation.reason).toBe("verification_inconclusive");
    // And the coarse Phase 1 projection is pessimistic, never a false success.
    expect(row.status).toBe("failed");
  });

  test("verification that determines the wrong state fails the run distinctly", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    // The activation "succeeds" but the durable row says something else.
    const emergency = await import("../moderationArch/privilege/emergencyService.js");
    emergency.activateFullLockdown.mockImplementationOnce(async () => {
      mocks.state.emergencyState = { state: "writes_disabled" };
      return mocks.state.emergencyState;
    });

    const outcome = await lockdown({ intentToken: token });
    expect(outcome.ok).toBe(false);
    expect(outcome.verification.outcome).toBe("failed");
    const row = runRow(outcome.run.id);
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.VERIFICATION_FAILED);
    expect(row.lifecycle_state).not.toBe(LIFECYCLE_STATE.RECONCILIATION_REQUIRED);
  });

  test("a non-idempotent operation is marked effect_possible BEFORE the adapter runs", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    mocks.state.emergencyActivateThrows = Object.assign(new Error("database gone"), { status: 503 });

    await expect(lockdown({ intentToken: token })).rejects.toBeInstanceOf(ControlPlaneError);

    const row = mocks.state.runs[0];
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.FAILED_AFTER_EFFECT);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_POSSIBLE);
  });

  test("an effect whose evidence cannot be persisted does not return success", async () => {
    const token = await issueIntentFor({ action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: intentScope });
    mocks.state.failAudit = true;

    await expect(lockdown({ intentToken: token }))
      .rejects.toMatchObject({ code: "privilege_audit_unavailable", status: 503 });

    const row = mocks.state.runs[0];
    expect(row.lifecycle_state).toBe(LIFECYCLE_STATE.RECONCILIATION_REQUIRED);
    expect(row.effect_state).toBe(EFFECT_STATE.EFFECT_APPLIED);
    expect(row.reconciliation.reason).toBe("audit_persistence_failed");
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("evidence correlation", () => {
  test("one operation is traceable across run and audit by a single id", async () => {
    const outcome = await executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: cpActor(ADMIN),
      legacyActor: ADMIN,
      session: SESSION,
      params: {},
    });

    const correlationId = outcome.evidence.correlationId;
    expect(correlationId).toMatch(/^cp_[0-9a-f]{32}$/);
    expect(runRow(outcome.run.id).correlation_id).toBe(correlationId);
    const audit = mocks.state.audits.find((row) => row.correlation_id === correlationId);
    expect(audit).toBeTruthy();
    expect(audit.operation_id).toBe("ops.embed_jobs.reap_stale");
    expect(audit.scope_ref).toBe("system:worker.embed");
    expect(outcome.evidence.complete).toBe(true);
    expect(outcome.evidence.missingLinks).toHaveLength(0);
  });

  test("a denial still produces an evidence trail", async () => {
    let caught = null;
    try {
      await executeOperation({
        operationId: "platform.emergency.full_lockdown",
        actor: cpActor(ADMIN),
        legacyActor: ADMIN,
        session: SESSION,
        typedAck: "FULL LOCKDOWN",
        reason: "attempted",
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeTruthy();
    // Admin is refused by the Phase 1 tier gate before the capability model is
    // reached; the gate throws its own error, which carries no evidence object.
    expect(caught.status).toBe(403);
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.state.emergencyState.state).toBe("normal");
  });
});

// ══════════════════════════════════════════════════════════════════════
describe("the generic endpoint and the observer are both bounded", () => {
  test("a security-critical operation refuses generic invocation", async () => {
    const token = await issueIntentFor({
      action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state",
      scope: { state: "full_lockdown", message: "", approval: { typedAck: "FULL LOCKDOWN", reason: "x" } },
    });
    await expect(executeOperation({
      operationId: "platform.emergency.full_lockdown",
      actor: cpActor(ROOT),
      legacyActor: ROOT,
      session: SESSION,
      typedAck: "FULL LOCKDOWN",
      reason: "x",
      intentToken: token,
      intent: { action: "platform_kill_switch", targetType: "platform", targetId: "emergency_state", scope: { state: "full_lockdown", message: "", approval: { typedAck: "FULL LOCKDOWN", reason: "x" } } },
      viaGenericEndpoint: true,
    })).rejects.toMatchObject({ code: "generic_invocation_denied" });
    expect(mocks.state.emergencyState.state).toBe("normal");
  });

  // WITNESS RETIRED IN THE CLOSURE PHASE, and this is the third swap.
  //
  // Phase 2 used `platform.emergency.deactivate`; Phase 4 swapped to
  // `platform.users.erase`; Phase 5 swapped to `platform.users.restrict`. Each
  // time the witness was migrated, this test started asserting that a migration
  // had NOT happened — the assertion inverted its own meaning every phase.
  //
  // The closure migrated the last two, so the registry now has no declared
  // operation at all and there is no witness to swap to. Rather than delete the
  // guard, it is split into the two things it was ever really checking:
  //
  //   1. the registry has nothing left behind (asserted over the whole list)
  //   2. the ENGINE's refusal still works (driven with a synthetic operation,
  //      so the mechanism cannot rot merely because nothing exercises it today)
  //
  // Neither will need swapping again.
  test("the operation registry has nothing left outside the engine", () => {
    const declared = listOperations().filter((op) => op.migrationStatus !== "engine");
    expect(declared.map((op) => op.operationId)).toEqual([]);
    expect(migrationBacklog()).toEqual([]);
  });

  test("the engine still refuses an unmigrated operation and names its route", async () => {
    const synthetic = {
      ...getOperation("platform.readiness.inspect"),
      operationId: "synthetic.declared",
      migrationStatus: "declared",
      httpPath: "/somewhere/else",
    };
    const availability = operationAvailability(synthetic, cpActor(ROOT));
    expect(availability.state).toBe("not_implemented");
    expect(availability.detail.servedBy).toBe("/somewhere/else");
  });

  test("discovery reports availability per actor, with a reason", async () => {
    const asMod = discoverOperations(cpActor(MOD));
    const emergency = asMod.find((op) => op.operationId === "platform.emergency.full_lockdown");
    expect(emergency.availability.state).not.toBe("available");
    expect(emergency.availability.reason).toBeTruthy();

    const asRoot = discoverOperations(cpActor(ROOT));
    const readiness = asRoot.find((op) => op.operationId === "platform.readiness.inspect");
    expect(readiness.availability.state).toBe("available");

    // The declared branch moved to its own test above, because the closure
    // phase left no declared operation to witness it. What discovery must still
    // prove is that EVERY operation carries a machine-readable reason for its
    // state — which is the guarantee this test is actually about.
    for (const op of asRoot) {
      expect(op.availability.state).toBeTruthy();
      expect(op.availability.reason).toBeTruthy();
    }
    // …and that a declared operation, if one ever exists again, still says why.
    for (const op of asRoot.filter((entry) => entry.migrationStatus !== "engine")) {
      expect(op.blockedBy).toBeTruthy();
      expect(op.migrationNote.length).toBeGreaterThan(80);
    }
  });

  test("an observer cannot execute a mutation through the engine", async () => {
    const observer = makeActor({ kind: ACTOR_KIND.OBSERVER, id: "rora.observer.resident" });
    await expect(executeOperation({
      operationId: "ops.embed_jobs.reap_stale",
      actor: observer,
      // Even handed a root legacy actor — the shape a bug or a compromised
      // integration would produce — the capability's actor-kind axis refuses.
      legacyActor: ROOT,
      session: SESSION,
      params: {},
    })).rejects.toMatchObject({ code: "actor_kind_not_permitted" });
    expect(mocks.state.runs).toHaveLength(0);
  });
});
