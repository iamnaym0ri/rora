/**
 * CHILD-SAFETY EXTERNAL REPORTING — the interface, built and DISABLED.
 *
 * What this is (handoff §7, contract §3.9, M09.2):
 *   - a review-gated outbox over `child_safety_report_submissions`, one row per
 *     (case, object), so a retry or a second operator never files twice;
 *   - acknowledgement recording and unknown-outcome reconciliation, so a
 *     submission whose response was lost is looked up before anything is
 *     resent;
 *   - an explicit activation check that answers `enabled: false` unless the
 *     active policy turns reporting on AND credentials are configured AND the
 *     provider adapter is a real, approved integration. At launch none of the
 *     three is true.
 *
 * What this is NOT:
 *   - It is not reachable from any classifier. `prepareSubmission` accepts a
 *     case reference and a PERSON's review attestation, and refuses any input
 *     that carries a score, a likelihood or a verdict. A general classifier
 *     never produces a case (contract §0.4), and nothing here would read its
 *     output if it did.
 *   - It does not replace the root-only manual record
 *     (`childSafetyCaseService.recordExternalReport`), which keeps working
 *     unchanged. A case with a manually recorded report is refused here, so the
 *     two paths cannot both report the same case.
 *   - It makes no external call. The NCMEC adapter is an interface stub that
 *     raises `pending_access`; the vendor protocol, credentials and approved
 *     test procedure are pending access and are not fabricated here.
 *
 * Statutory compliance is NOT claimed by this code. The reviewer and
 * preservation workflows are drafts for the responsible operator and counsel.
 *
 * NOT WIRED TO ANY ROUTE at launch. Whoever exposes it must put it behind the
 * same gates as the other child-safety routes (a live privileged session of an
 * admin/root safety operator, step-up for anything that sends), and the
 * database functions (prepare/transition_child_safety_report_submission_v1)
 * should take the session reference too, as decide_reviewed_post_v1 and
 * media_safety_human_decision_v1 do — today they bind only the account.
 */

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";

/** `child_safety_report_submissions.state` (DB CHECK, contract §3.9). */
export const SUBMISSION_STATES = Object.freeze({
  SUBMITTED: "submitted",
  FINISHED: "finished",
  RETRACTED: "retracted",
  UNKNOWN: "unknown",
});

/**
 * Local, pre-submission state. A prepared row exists so the reviewed intent is
 * durable before any network call; it is represented as `state: null` in the
 * table (nothing has been sent) and named here for readability.
 */
export const PREPARED = "prepared";

/** Bases a person may attest. A classifier output is not one of them. */
export const REVIEW_BASES = Object.freeze([
  "human_review",
  "specialist_match_confirmed_by_human",
]);

/** Fields that would carry classifier output into a report. Refused outright. */
const CLASSIFIER_FIELDS = Object.freeze([
  "score", "scores", "likelihood", "likelihoods", "confidence", "confidenceScores",
  "verdict", "safeSearch", "safe_search", "classifier", "signals", "providerResult",
]);

/** Credential hook names. Read for presence only; never logged or returned. */
export const REPORTING_CREDENTIAL_ENV = Object.freeze([
  "RORA_CHILD_SAFETY_REPORTING_USERNAME",
  "RORA_CHILD_SAFETY_REPORTING_PASSWORD",
]);

export class ChildSafetyReportingError extends Error {
  constructor(code, status = 409, details = undefined) {
    super(code);
    this.name = "ChildSafetyReportingError";
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }
}

/**
 * The provider adapter for the US CyberTipline. A STUB: every operation raises
 * `pending_access`. `ready` is false, which by itself keeps reporting disabled.
 */
export function createNcmecReportingAdapter() {
  const pending = () => {
    throw new ChildSafetyReportingError("pending_access", 503, {
      provider: "ncmec.cybertipline",
      note: "The reporting protocol, credentials and approved test procedure are pending access.",
    });
  };
  return Object.freeze({
    id: "ncmec.cybertipline",
    ready: false,
    submit: pending,
    lookup: pending,
    finish: pending,
    retract: pending,
  });
}

/**
 * Whether automated submission may run at all. Every reason is listed so an
 * operator sees exactly what is missing; nothing secret is returned.
 */
export function reportingActivation({ policyConfig = null, env = process.env, adapter = createNcmecReportingAdapter() } = {}) {
  const reasons = [];
  const policyEnabled = policyConfig?.mediaSafety?.reporting?.enabled === true;
  if (!policyEnabled) reasons.push("policy_reporting_disabled");
  const credentialsPresent = REPORTING_CREDENTIAL_ENV.every((name) => String(env?.[name] || "").trim().length > 0);
  if (!credentialsPresent) reasons.push("credentials_absent");
  if (!adapter || adapter.ready !== true) reasons.push("adapter_pending_access");
  return Object.freeze({
    enabled: reasons.length === 0,
    reasons: Object.freeze(reasons),
    provider: adapter?.id || null,
    policyEnabled,
    credentialsPresent,
  });
}

function assertNoClassifierInput(input, path = "input") {
  if (!input || typeof input !== "object") return;
  for (const [key, value] of Object.entries(input)) {
    if (CLASSIFIER_FIELDS.includes(key)) {
      throw new ChildSafetyReportingError("classifier_input_refused", 400, { field: `${path}.${key}` });
    }
    if (value && typeof value === "object") assertNoClassifierInput(value, `${path}.${key}`);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CASE_REF = /^RORA-[0-9a-f-]{36}$/;

/** Every write is made under the operator's live privileged session (DB 13). */
function requireSession(sessionId) {
  if (!UUID.test(String(sessionId || ""))) throw new ChildSafetyReportingError("safety_operator_session_required", 403);
}

function validateReview(review, now) {
  if (!review || typeof review !== "object") throw new ChildSafetyReportingError("human_review_required", 400);
  if (!UUID.test(String(review.actorId || ""))) throw new ChildSafetyReportingError("human_review_required", 400);
  if (review.decision !== "report") throw new ChildSafetyReportingError("review_decision_not_report", 400);
  if (!REVIEW_BASES.includes(review.basis)) throw new ChildSafetyReportingError("review_basis_invalid", 400);
  const at = Date.parse(review.reviewedAt || "");
  if (!Number.isFinite(at) || at > now().getTime()) throw new ChildSafetyReportingError("review_time_must_be_actual", 400);
}

/**
 * The default store: reads the table and writes through SECURITY DEFINER
 * functions the DB workstream owns (names recorded in the MOD report as
 * assumed). `service_role` holds SELECT only, like `child_safety_cases`.
 */
export function createSupabaseReportingStore(db = supabase) {
  const translate = (error) => {
    const message = String(error?.message || "");
    // DB migration 13's refusals.
    for (const [code, status] of [["safety_operator_session_required", 403], ["safety_operator_required", 403],
      ["case_not_found", 404], ["submission_not_found", 404],
      ["submission_state_conflict", 409], ["reporting_disabled", 409], ["review_invalid", 400]]) {
      if (message.includes(code)) return new ChildSafetyReportingError(code, status);
    }
    return new ChildSafetyReportingError("reporting_store_unavailable", 503);
  };
  return {
    async getCase(caseReference) {
      const { data, error } = await db.from("child_safety_cases")
        .select("case_reference, subject_type, subject_id, state, external_report_status")
        .eq("case_reference", caseReference).maybeSingle();
      if (error) throw translate(error);
      return data || null;
    },
    async findSubmission(caseReference, objectId) {
      const { data, error } = await db.from("child_safety_report_submissions")
        .select("*").eq("case_reference", caseReference).eq("object_id", objectId).maybeSingle();
      if (error) throw translate(error);
      return data || null;
    },
    async getSubmission(id) {
      const { data, error } = await db.from("child_safety_report_submissions").select("*").eq("id", id).maybeSingle();
      if (error) throw translate(error);
      return data || null;
    },
    async listByState(state, limit) {
      const { data, error } = await db.from("child_safety_report_submissions")
        .select("*").eq("state", state).order("updated_at", { ascending: true }).limit(limit);
      if (error) throw translate(error);
      return data || [];
    },
    // Both functions require the actor's live privileged session (p_session_ref).
    async prepare({ caseReference, objectId, actorId, sessionId, review, idempotencyKey }) {
      const { data, error } = await db.rpc("prepare_child_safety_report_submission_v1", {
        p_case: caseReference, p_object: objectId, p_actor: actorId, p_session_ref: sessionId,
        p_review: review, p_idempotency_key: idempotencyKey,
      });
      if (error) throw translate(error);
      return Array.isArray(data) ? data[0] : data;
    },
    async transition({ id, fromStates, state, actorId, sessionId, externalReference = null, detail = {} }) {
      const { data, error } = await db.rpc("transition_child_safety_report_submission_v1", {
        p_id: id, p_from: fromStates, p_state: state, p_actor: actorId, p_session_ref: sessionId,
        p_external_reference: externalReference, p_detail: detail,
      });
      if (error) throw translate(error);
      return Array.isArray(data) ? data[0] : data;
    },
  };
}

/**
 * The service. Every dependency is injectable so the contract is exercised
 * without a database or a network.
 */
export function createChildSafetyReportingService({
  store = createSupabaseReportingStore(),
  adapter = createNcmecReportingAdapter(),
  getPolicyConfig = async () => null,
  env = process.env,
  now = () => new Date(),
  logger = defaultLogger,
} = {}) {
  async function status() {
    return reportingActivation({ policyConfig: await getPolicyConfig(), env, adapter });
  }

  async function requireEnabled() {
    const activation = await status();
    if (!activation.enabled) {
      throw new ChildSafetyReportingError("reporting_disabled", 409, { reasons: activation.reasons });
    }
    return activation;
  }

  /**
   * Record a PERSON's decision to report one object of an open case. Durable
   * before any network call; deduplicated on (case, object). Allowed while
   * reporting is disabled, because preparing is not sending: the reviewed
   * intent then waits for activation or for the manual root path.
   */
  async function prepareSubmission({ caseReference, objectId, review, sessionId, ...rest } = {}) {
    assertNoClassifierInput(rest, "input");
    requireSession(sessionId);
    assertNoClassifierInput(review, "review");
    if (!CASE_REF.test(String(caseReference || ""))) throw new ChildSafetyReportingError("case_reference_invalid", 400);
    if (!UUID.test(String(objectId || ""))) throw new ChildSafetyReportingError("object_reference_invalid", 400);
    validateReview(review, now);

    const kase = await store.getCase(caseReference);
    if (!kase) throw new ChildSafetyReportingError("case_not_found", 404);
    if (["resolved", "closed_no_escalation"].includes(kase.state)) {
      throw new ChildSafetyReportingError("case_not_open", 409);
    }
    // The manual record and this outbox are two doors to one act. A case that
    // already carries a recorded report is not reported again from here.
    if (kase.external_report_status && kase.external_report_status !== "not_reported") {
      throw new ChildSafetyReportingError("already_reported_manually", 409);
    }

    const existing = await store.findSubmission(caseReference, objectId);
    if (existing) return { submission: existing, deduplicated: true };

    const idempotencyKey = `${caseReference}:${String(objectId).toLowerCase()}`;
    const submission = await store.prepare({
      caseReference,
      objectId,
      actorId: review.actorId,
      sessionId,
      idempotencyKey,
      review: { decision: review.decision, basis: review.basis, reviewedAt: review.reviewedAt, actorId: review.actorId },
    });
    return { submission, deduplicated: false };
  }

  /**
   * Send a prepared submission. Refused while disabled. A lost response is
   * recorded as `unknown` and must be reconciled — never blindly resent.
   */
  async function submit({ submissionId, actorId, sessionId }) {
    requireSession(sessionId);
    await requireEnabled();
    const row = await store.getSubmission(submissionId);
    if (!row) throw new ChildSafetyReportingError("submission_not_found", 404);
    if (row.state === SUBMISSION_STATES.UNKNOWN) throw new ChildSafetyReportingError("reconcile_before_resubmit", 409);
    if (row.state) return { submission: row, alreadySubmitted: true };
    let outcome;
    try {
      outcome = await adapter.submit({ idempotencyKey: row.idempotency_key, caseReference: row.case_reference, objectId: row.object_id });
    } catch (error) {
      if (error?.code === "pending_access") throw error;
      // Definite refusals carry `definite: true` from the adapter and leave the
      // row prepared; anything else may have reached the provider.
      if (error?.definite === true) {
        logger.warn({ submissionId, code: error?.code }, "Child-safety report submission refused by the provider");
        throw new ChildSafetyReportingError("provider_refused", 502);
      }
      const unknown = await store.transition({
        id: row.id, fromStates: [null], state: SUBMISSION_STATES.UNKNOWN, actorId, sessionId,
        detail: { at: now().toISOString(), error: String(error?.code || "outcome_unknown") },
      });
      return { submission: unknown, outcomeUnknown: true };
    }
    const submitted = await store.transition({
      id: row.id, fromStates: [null, SUBMISSION_STATES.UNKNOWN], state: SUBMISSION_STATES.SUBMITTED, actorId, sessionId,
      externalReference: outcome?.reference || null, detail: { at: now().toISOString() },
    });
    return { submission: submitted };
  }

  /**
   * Resolve `unknown` rows by asking the provider about the idempotency key.
   * Found → submitted. Definitely absent → back to prepared (eligible for one
   * resend with the SAME key). Still unanswerable → stays unknown.
   */
  async function reconcileUnknown({ actorId, sessionId, limit = 20 } = {}) {
    requireSession(sessionId);
    await requireEnabled();
    const rows = await store.listByState(SUBMISSION_STATES.UNKNOWN, Math.min(50, Math.max(1, limit)));
    const out = { reconciled: 0, stillUnknown: 0, absent: 0 };
    for (const row of rows) {
      let found;
      try {
        found = await adapter.lookup({ idempotencyKey: row.idempotency_key });
      } catch (error) {
        if (error?.code === "pending_access") throw error;
        out.stillUnknown += 1;
        continue;
      }
      if (found?.exists === true) {
        await store.transition({ id: row.id, fromStates: [SUBMISSION_STATES.UNKNOWN], state: SUBMISSION_STATES.SUBMITTED, actorId, sessionId,
          externalReference: found.reference || null, detail: { reconciledAt: now().toISOString() } });
        out.reconciled += 1;
      } else if (found?.exists === false) {
        await store.transition({ id: row.id, fromStates: [SUBMISSION_STATES.UNKNOWN], state: null, actorId, sessionId,
          detail: { reconciledAbsentAt: now().toISOString() } });
        out.absent += 1;
      } else {
        out.stillUnknown += 1;
      }
    }
    return out;
  }

  /** The provider's acknowledgement closes a submission. Requires a real reference. */
  async function recordAcknowledgement({ submissionId, actorId, sessionId, acknowledgementReference }) {
    requireSession(sessionId);
    const reference = String(acknowledgementReference || "").trim();
    if (!reference || reference.length > 300) throw new ChildSafetyReportingError("acknowledgment_reference_required", 400);
    const row = await store.getSubmission(submissionId);
    if (!row) throw new ChildSafetyReportingError("submission_not_found", 404);
    if (row.state === SUBMISSION_STATES.FINISHED) return { submission: row, alreadyFinished: true };
    if (row.state !== SUBMISSION_STATES.SUBMITTED) throw new ChildSafetyReportingError("submission_state_conflict", 409);
    const finished = await store.transition({ id: row.id, fromStates: [SUBMISSION_STATES.SUBMITTED], state: SUBMISSION_STATES.FINISHED,
      actorId, sessionId, detail: { acknowledgementReference: reference, at: now().toISOString() } });
    return { submission: finished };
  }

  /**
   * Retract a SENT report, with the provider first. A prepared submission was
   * never sent and stays as the record of the reviewed intent (the database
   * allows prepared → submitted | unknown only); there is nothing to retract.
   */
  async function retract({ submissionId, actorId, sessionId, reason }) {
    requireSession(sessionId);
    const why = String(reason || "").trim();
    if (why.length < 12 || why.length > 500) throw new ChildSafetyReportingError("retraction_reason_required", 400);
    const row = await store.getSubmission(submissionId);
    if (!row) throw new ChildSafetyReportingError("submission_not_found", 404);
    if (row.state === SUBMISSION_STATES.RETRACTED) return { submission: row, alreadyRetracted: true };
    if (row.state === SUBMISSION_STATES.UNKNOWN) throw new ChildSafetyReportingError("reconcile_before_retract", 409);
    if (!row.state) throw new ChildSafetyReportingError("submission_not_sent", 409);
    if (row.state !== SUBMISSION_STATES.SUBMITTED) throw new ChildSafetyReportingError("submission_state_conflict", 409);
    await requireEnabled();
    await adapter.retract({ idempotencyKey: row.idempotency_key, reference: row.external_reference });
    const retracted = await store.transition({ id: row.id, fromStates: [SUBMISSION_STATES.SUBMITTED], state: SUBMISSION_STATES.RETRACTED,
      actorId, sessionId, detail: { reason: why, at: now().toISOString() } });
    return { submission: retracted };
  }

  return Object.freeze({ status, prepareSubmission, submit, reconcileUnknown, recordAcknowledgement, retract });
}
