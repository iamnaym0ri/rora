// CHILD-SAFETY REPORTING INTERFACE — built, review-gated, DISABLED (M09.2).
//
//   SUPABASE_URL=http://reporting.invalid SUPABASE_SERVICE_ROLE_KEY=not-a-key REDIS_URL= \
//     node --test tests/modMediaSafetyChildSafetyReporting.test.mjs
//
// In-memory store and fake adapters only. No database, no network, no .env.

import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://reporting.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "reporting-tests-not-a-key";

const {
  createChildSafetyReportingService, createNcmecReportingAdapter, reportingActivation,
  SUBMISSION_STATES, REPORTING_CREDENTIAL_ENV,
} = await import("../moderationArch/childSafety/childSafetyReportingService.js");

const CASE = "RORA-11111111-2222-4333-8444-555555555555";
const OBJECT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const ACTOR = "99999999-8888-4777-8666-555555555555";
const SESSION = "77777777-6666-4555-8444-333333333333";
const silent = { warn() {}, info() {}, error() {} };
const review = (extra = {}) => ({ actorId: ACTOR, decision: "report", basis: "human_review", reviewedAt: "2026-10-06T10:00:00Z", ...extra });
const CREDS = Object.fromEntries(REPORTING_CREDENTIAL_ENV.map((name) => [name, "configured"]));
const ENABLED_POLICY = { mediaSafety: { reporting: { enabled: true } } };

function memoryStore({ caseRow = { case_reference: CASE, state: "open", external_report_status: "not_reported" } } = {}) {
  const rows = new Map();
  let seq = 0;
  const transitions = [];
  return {
    rows, transitions,
    async getCase(ref) { return ref === CASE ? caseRow : null; },
    async findSubmission(ref, obj) { return [...rows.values()].find((r) => r.case_reference === ref && r.object_id === obj) || null; },
    async getSubmission(id) { return rows.get(id) || null; },
    async listByState(state) { return [...rows.values()].filter((r) => r.state === state); },
    async prepare({ caseReference, objectId, actorId, review: reviewed, idempotencyKey }) {
      const row = { id: `s${++seq}`, case_reference: caseReference, object_id: objectId, prepared_by: actorId, review: reviewed,
        idempotency_key: idempotencyKey, state: null, external_reference: null };
      rows.set(row.id, row);
      return row;
    },
    async transition({ id, fromStates, state, externalReference, detail }) {
      const row = rows.get(id);
      // The database's transition table (migration 13).
      const allowed = row && (row.state == null ? ["submitted", "unknown"].includes(state)
        : row.state === "unknown" ? state == null || state === "submitted"
          : row.state === "submitted" ? ["finished", "retracted", "unknown"].includes(state) : false);
      if (!row || !fromStates.includes(row.state) || !allowed) throw Object.assign(new Error("submission_state_conflict"), { code: "submission_state_conflict" });
      transitions.push({ id, from: row.state, to: state, detail });
      Object.assign(row, { state, ...(externalReference ? { external_reference: externalReference } : {}) });
      return row;
    },
  };
}

function readyAdapter(behaviour = {}) {
  const calls = { submit: 0, lookup: 0, retract: 0 };
  return {
    calls,
    id: "test.provider", ready: true,
    async submit(args) { calls.submit += 1; if (behaviour.submit) return behaviour.submit(args); return { reference: "EXT-1" }; },
    async lookup(args) { calls.lookup += 1; return behaviour.lookup ? behaviour.lookup(args) : { exists: true, reference: "EXT-1" }; },
    async retract() { calls.retract += 1; return { ok: true }; },
  };
}

test("launch configuration: disabled, with every missing piece named and nothing secret returned", () => {
  const activation = reportingActivation({ policyConfig: null, env: {} });
  assert.equal(activation.enabled, false);
  assert.deepEqual([...activation.reasons].sort(), ["adapter_pending_access", "credentials_absent", "policy_reporting_disabled"]);
  // Even with policy and credentials present, the NCMEC adapter is a stub.
  const stillOff = reportingActivation({ policyConfig: ENABLED_POLICY, env: CREDS });
  assert.equal(stillOff.enabled, false);
  assert.deepEqual([...stillOff.reasons], ["adapter_pending_access"]);
  assert.equal(JSON.stringify(stillOff).includes("configured"), false, "credential values are never echoed");
});

test("the NCMEC adapter is an interface stub that raises pending_access", () => {
  const adapter = createNcmecReportingAdapter();
  assert.equal(adapter.ready, false);
  assert.throws(() => adapter.submit({}), (error) => error.code === "pending_access");
  assert.throws(() => adapter.lookup({}), (error) => error.code === "pending_access");
});

test("submission is refused while disabled; preparing the reviewed intent is not sending", async () => {
  const store = memoryStore();
  const service = createChildSafetyReportingService({ store, env: {}, logger: silent });
  const { submission } = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION });
  assert.equal(submission.state, null);
  await assert.rejects(service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION }),
    (error) => error.code === "reporting_disabled" && error.details.reasons.length === 3);
  await assert.rejects(service.reconcileUnknown({ actorId: ACTOR, sessionId: SESSION }), (error) => error.code === "reporting_disabled");
});

test("no path from a classifier: score, likelihood and verdict inputs are refused", async () => {
  const service = createChildSafetyReportingService({ store: memoryStore(), env: {}, logger: silent });
  for (const extra of [{ score: 0.99 }, { likelihood: "VERY_LIKELY" }, { providerResult: { adult: 5 } }]) {
    await assert.rejects(service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION, ...extra }),
      (error) => error.code === "classifier_input_refused");
  }
  await assert.rejects(service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review({ confidence: 0.9 }), sessionId: SESSION }),
    (error) => error.code === "classifier_input_refused");
  for (const bad of [null, review({ decision: "pass" }), review({ basis: "general_classifier" }), review({ actorId: "system" }),
    review({ reviewedAt: "2999-01-01T00:00:00Z" })]) {
    await assert.rejects(service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: bad, sessionId: SESSION }));
  }
});

test("dedupe on (case, object): a second operator or a retry does not create a second submission", async () => {
  const store = memoryStore();
  const service = createChildSafetyReportingService({ store, env: {}, logger: silent });
  const first = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION });
  const second = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT.toUpperCase().toLowerCase(), review: review(), sessionId: SESSION });
  assert.equal(second.deduplicated, true);
  assert.equal(second.submission.id, first.submission.id);
  assert.equal(store.rows.size, 1);
});

test("a case with a manually recorded report is refused here; the root manual path is unchanged", async () => {
  const store = memoryStore({ caseRow: { case_reference: CASE, state: "awaiting_external_report", external_report_status: "reported" } });
  const service = createChildSafetyReportingService({ store, env: {}, logger: silent });
  await assert.rejects(service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION }),
    (error) => error.code === "already_reported_manually");
  const closed = createChildSafetyReportingService({ store: memoryStore({ caseRow: { case_reference: CASE, state: "resolved", external_report_status: "not_reported" } }), env: {}, logger: silent });
  await assert.rejects(closed.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION }),
    (error) => error.code === "case_not_open");
});

test("enabled (fake approved adapter): submit, acknowledge; a lost response becomes unknown and is reconciled, never resent", async () => {
  const store = memoryStore();
  let lose = true;
  const adapter = readyAdapter({ submit: () => { if (lose) { lose = false; throw Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }); } return { reference: "EXT-9" }; } });
  const service = createChildSafetyReportingService({ store, adapter, env: CREDS, getPolicyConfig: async () => ENABLED_POLICY, logger: silent });
  assert.equal((await service.status()).enabled, true);
  const { submission } = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION });
  const first = await service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION });
  assert.equal(first.outcomeUnknown, true);
  assert.equal(store.rows.get(submission.id).state, SUBMISSION_STATES.UNKNOWN);
  await assert.rejects(service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION }),
    (error) => error.code === "reconcile_before_resubmit", "an unknown outcome is never blindly resent");
  assert.equal(adapter.calls.submit, 1);
  const reconciled = await service.reconcileUnknown({ actorId: ACTOR, sessionId: SESSION });
  assert.equal(reconciled.reconciled, 1);
  assert.equal(store.rows.get(submission.id).state, SUBMISSION_STATES.SUBMITTED);
  await assert.rejects(service.recordAcknowledgement({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, acknowledgementReference: "" }));
  const ack = await service.recordAcknowledgement({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, acknowledgementReference: "ACK-1" });
  assert.equal(ack.submission.state, SUBMISSION_STATES.FINISHED);
  const again = await service.recordAcknowledgement({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, acknowledgementReference: "ACK-1" });
  assert.equal(again.alreadyFinished, true);
});

test("reconciliation: provider says absent → prepared again with the same key; unanswerable → stays unknown", async () => {
  const store = memoryStore();
  const adapter = readyAdapter({ submit: () => { throw new Error("socket hang up"); }, lookup: () => ({ exists: false }) });
  const service = createChildSafetyReportingService({ store, adapter, env: CREDS, getPolicyConfig: async () => ENABLED_POLICY, logger: silent });
  const { submission } = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION });
  await service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION });
  const out = await service.reconcileUnknown({ actorId: ACTOR, sessionId: SESSION });
  assert.equal(out.absent, 1);
  assert.equal(store.rows.get(submission.id).state, null);
  assert.equal(store.rows.get(submission.id).idempotency_key, `${CASE}:${OBJECT}`);
});

test("a definite provider refusal leaves the row prepared; only a SENT report can be retracted", async () => {
  const store = memoryStore();
  let refuse = true;
  const adapter = readyAdapter({ submit: () => { if (refuse) throw Object.assign(new Error("bad"), { definite: true, code: "invalid" }); return { reference: "EXT-2" }; } });
  const service = createChildSafetyReportingService({ store, adapter, env: CREDS, getPolicyConfig: async () => ENABLED_POLICY, logger: silent });
  const { submission } = await service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review(), sessionId: SESSION });
  await assert.rejects(service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION }), (error) => error.code === "provider_refused");
  assert.equal(store.rows.get(submission.id).state, null);
  await assert.rejects(service.retract({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, reason: "short" }));
  await assert.rejects(service.retract({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, reason: "duplicate of an existing referral" }),
    (error) => error.code === "submission_not_sent", "the database allows prepared → submitted | unknown only");
  refuse = false;
  await service.submit({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION });
  const retracted = await service.retract({ submissionId: submission.id, actorId: ACTOR, sessionId: SESSION, reason: "duplicate of an existing referral" });
  assert.equal(retracted.submission.state, SUBMISSION_STATES.RETRACTED);
  assert.equal(adapter.calls.retract, 1, "a sent report is retracted with the provider first");
});

test("the Supabase store maps the database's refusals to typed errors", async () => {
  const { createSupabaseReportingStore } = await import("../moderationArch/childSafety/childSafetyReportingService.js");
  for (const [message, code, status] of [["review_invalid", "review_invalid", 400], ["reporting_disabled", "reporting_disabled", 409],
    ["safety_operator_required", "safety_operator_required", 403],
    ["safety_operator_session_required", "safety_operator_session_required", 403], ["something else", "reporting_store_unavailable", 503]]) {
    const store = createSupabaseReportingStore({ rpc: async () => ({ data: null, error: { message } }) });
    await assert.rejects(store.prepare({ caseReference: CASE, objectId: OBJECT, actorId: ACTOR, review: {}, idempotencyKey: "k" }),
      (error) => error.code === code && error.status === status);
  }
  const calls = [];
  const store = createSupabaseReportingStore({ rpc: async (name, params) => { calls.push({ name, params }); return { data: [{ id: "s1" }], error: null }; } });
  await store.transition({ id: "s1", fromStates: [null], state: "submitted", actorId: ACTOR, sessionId: SESSION, externalReference: "E", detail: {} });
  assert.deepEqual(calls[0], { name: "transition_child_safety_report_submission_v1",
    params: { p_id: "s1", p_from: [null], p_state: "submitted", p_actor: ACTOR, p_session_ref: SESSION, p_external_reference: "E", p_detail: {} } });
  await store.prepare({ caseReference: CASE, objectId: OBJECT, actorId: ACTOR, sessionId: SESSION, review: { decision: "report" }, idempotencyKey: "k" });
  assert.deepEqual(calls[1], { name: "prepare_child_safety_report_submission_v1",
    params: { p_case: CASE, p_object: OBJECT, p_actor: ACTOR, p_session_ref: SESSION, p_review: { decision: "report" }, p_idempotency_key: "k" } });
});

test("every reporting write needs the operator's live session (typed 403, nothing written)", async () => {
  const { createChildSafetyReportingService } = await import("../moderationArch/childSafety/childSafetyReportingService.js");
  let writes = 0;
  const store = new Proxy({}, { get: () => async () => { writes += 1; return null; } });
  const service = createChildSafetyReportingService({ store, getPolicyConfig: async () => null, env: {} });
  for (const call of [
    () => service.prepareSubmission({ caseReference: CASE, objectId: OBJECT, review: review() }),
    () => service.submit({ submissionId: "s1", actorId: ACTOR }),
    () => service.reconcileUnknown({ actorId: ACTOR }),
    () => service.recordAcknowledgement({ submissionId: "s1", actorId: ACTOR, acknowledgementReference: "ACK" }),
    () => service.retract({ submissionId: "s1", actorId: ACTOR, sessionId: "not-a-session", reason: "duplicate of an existing referral" }),
  ]) {
    await assert.rejects(call(), (error) => error.code === "safety_operator_session_required" && error.status === 403);
  }
  assert.equal(writes, 0);
});
