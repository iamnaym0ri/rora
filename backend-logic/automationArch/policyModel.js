// RORA CONTROL PLANE — Phase 5. THE AUTOMATION POLICY STORE.
//
// The only reader and writer of the four automation relations. No
// authorization here; the policy CRUD operations are registered control-plane
// operations (§24) and the runner performs its own gate.
//
// ─── FAIL CLOSED IS A PROPERTY OF THIS FILE, NOT A CONVENTION ───────────────
//
// §19/§99: no policy → no action; unknown policy state → no action; unavailable
// policy store → NO ACTION. Every read here THROWS on error rather than
// returning an empty result, because an empty result and an unreadable store
// are the same shape and only one of them is safe to treat as "nothing to do".
// The runner catches the throw and records `automation_paused` /
// `policy_disabled` rather than proceeding.

import { supabase } from "../shared/db.js";

const POLICY_COLUMNS =
  "id, policy_key, operation_id, scope_ref, mode, enabled, effective_from, effective_until,"
  + " cooldown_seconds, max_attempts_per_incident, max_attempts_per_hour, max_consecutive_failures,"
  + " breaker_state, breaker_tripped_at, breaker_reason, consecutive_failures,"
  + " last_evaluated_at, last_fired_at, version, description, created_at, created_by_account_id,"
  + " updated_at, enabled_at, enabled_by_account_id, disabled_at, disabled_by_account_id, correlation_id";

function unwrap({ data, error }, code) {
  if (error) throw Object.assign(new Error(error.message || code), { code, status: 503 });
  return data;
}

export function createPolicyModel({ db = supabase } = {}) {
  // ─── Runtime posture (§62–§64) ──────────────────────────────────

  /**
   * The global automation posture.
   *
   * Returns `paused` when the row is MISSING, not just when it says paused.
   * §64: "Do not default to automation enabled when state cannot be loaded."
   * The database default is also `paused`, so this is the second of two
   * independent expressions of the same rule.
   */
  async function readRuntimeState() {
    const { data, error } = await db.from("automation_runtime_state").select("*").eq("id", 1).maybeSingle();
    if (error) throw Object.assign(new Error(error.message), { code: "automation_runtime_read_failed", status: 503 });
    if (!data) {
      return { posture: "paused", paused_reason: "automation_runtime_state_row_absent", changed_at: null, synthesized: true };
    }
    return { ...data, synthesized: false };
  }

  async function setRuntimePosture({ posture, reason, changedByAccountId, correlationId = null }) {
    return unwrap(await db.from("automation_runtime_state").upsert({
      id: 1,
      posture,
      paused_reason: posture === "paused" ? reason : null,
      changed_at: new Date().toISOString(),
      changed_by_account_id: changedByAccountId || null,
      correlation_id: correlationId,
    }, { onConflict: "id" }).select("*").single(), "automation_runtime_write_failed");
  }

  // ─── Policies ───────────────────────────────────────────────────

  async function createPolicy(row, conditions) {
    const policy = unwrap(await db.from("automation_policies").insert(row).select(POLICY_COLUMNS).single(),
      "automation_policy_create_failed");
    if (conditions?.length) {
      try {
        unwrap(await db.from("automation_policy_conditions").insert(
          conditions.map((condition, position) => ({
            policy_id: policy.id, condition_kind: condition.kind, params: condition.params || {}, position,
          })),
        ).select("policy_id"), "automation_policy_condition_create_failed");
      } catch (error) {
        // A policy with no conditions would be a policy that fires on nothing
        // but LOOKS armed. Disable it rather than leave that row.
        await db.from("automation_policies").update({ enabled: false }).eq("id", policy.id);
        throw error;
      }
    }
    return { ...policy, conditions: conditions || [] };
  }

  async function readConditions(policyId) {
    const rows = unwrap(await db.from("automation_policy_conditions")
      .select("id, condition_kind, params, position").eq("policy_id", policyId).order("position", { ascending: true }),
    "automation_policy_conditions_read_failed") || [];
    return rows.map((row) => ({ id: row.id, kind: row.condition_kind, params: row.params || {}, position: row.position }));
  }

  async function getPolicy(id) {
    const policy = unwrap(await db.from("automation_policies").select(POLICY_COLUMNS).eq("id", id).maybeSingle(),
      "automation_policy_read_failed");
    if (!policy) return null;
    return { ...policy, conditions: await readConditions(policy.id) };
  }

  async function getPolicyByKey(policyKey) {
    const policy = unwrap(await db.from("automation_policies").select(POLICY_COLUMNS).eq("policy_key", policyKey).maybeSingle(),
      "automation_policy_read_failed");
    if (!policy) return null;
    return { ...policy, conditions: await readConditions(policy.id) };
  }

  async function listPolicies({ enabled = null, mode = null, limit = 200 } = {}) {
    let query = db.from("automation_policies").select(POLICY_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 200)));
    if (enabled !== null) query = query.eq("enabled", enabled);
    if (mode) query = query.eq("mode", mode);
    const rows = unwrap(await query, "automation_policies_read_failed") || [];
    return Promise.all(rows.map(async (row) => ({ ...row, conditions: await readConditions(row.id) })));
  }

  /** Bump `version` on every mutation so a decision can name the exact text it read. */
  async function updatePolicy(id, patch) {
    const current = unwrap(await db.from("automation_policies").select("version").eq("id", id).maybeSingle(),
      "automation_policy_read_failed");
    if (!current) return null;
    return unwrap(await db.from("automation_policies").update({
      ...patch,
      version: Number(current.version || 1) + 1,
      updated_at: new Date().toISOString(),
    }).eq("id", id).select(POLICY_COLUMNS).single(), "automation_policy_update_failed");
  }

  async function replaceConditions(policyId, conditions) {
    unwrap(await db.from("automation_policy_conditions").delete().eq("policy_id", policyId).select("id"),
      "automation_policy_conditions_clear_failed");
    if (!conditions?.length) return [];
    unwrap(await db.from("automation_policy_conditions").insert(
      conditions.map((condition, position) => ({
        policy_id: policyId, condition_kind: condition.kind, params: condition.params || {}, position,
      })),
    ).select("policy_id"), "automation_policy_conditions_write_failed");
    return readConditions(policyId);
  }

  // ─── Decisions (§32) ────────────────────────────────────────────

  /**
   * Record a decision.
   *
   * The unique partial index on `(fingerprint) WHERE decision='allowed' AND
   * NOT simulated` is the idempotency primitive (§69/§70): a duplicate ALLOWED
   * decision for unchanged evidence is refused by the database, so a restarted
   * runner mid-flight cannot double-execute. The `23505` is caught and turned
   * into a truthful `already_fired` rather than an error, because the second
   * caller has not failed — it has correctly declined to repeat.
   */
  async function recordDecision(row) {
    const { data, error } = await db.from("automation_policy_decisions").insert(row)
      .select("id, decision, fingerprint, evaluated_at").single();
    if (error) {
      if (error.code === "23505") return { alreadyFired: true, fingerprint: row.fingerprint };
      throw Object.assign(new Error(error.message), { code: "automation_decision_write_failed", status: 503 });
    }
    return { ...data, alreadyFired: false };
  }

  async function attachRunToDecision(decisionId, runId) {
    if (!decisionId || !runId) return;
    const { error } = await db.from("automation_policy_decisions").update({ run_id: runId }).eq("id", decisionId);
    if (error) throw Object.assign(new Error(error.message), { code: "automation_decision_link_failed", status: 503 });
  }

  async function listDecisions({ policyId = null, incidentId = null, limit = 100 } = {}) {
    let query = db.from("automation_policy_decisions")
      .select("id, policy_id, policy_key, policy_version, incident_id, operation_id, scope_ref, mode, decision, reason, fingerprint, conditions, evidence_refs, preview, run_id, simulated, correlation_id, evaluated_at")
      .order("evaluated_at", { ascending: false })
      .limit(Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 100)));
    if (policyId) query = query.eq("policy_id", policyId);
    if (incidentId) query = query.eq("incident_id", incidentId);
    return unwrap(await query, "automation_decisions_read_failed") || [];
  }

  /** Attempts inside a window, used by the attempt limits (§37). */
  async function countAttempts({ policyId, sinceIso, incidentId = null }) {
    let query = db.from("automation_policy_decisions").select("id", { count: "exact", head: true })
      .eq("policy_id", policyId).eq("decision", "allowed").eq("simulated", false)
      .gte("evaluated_at", sinceIso);
    if (incidentId) query = query.eq("incident_id", incidentId);
    const { count, error } = await query;
    if (error) throw Object.assign(new Error(error.message), { code: "automation_attempts_read_failed", status: 503 });
    return count ?? 0;
  }

  async function counts() {
    const [all, enabled, auto, fired, breakers] = await Promise.all([
      db.from("automation_policies").select("id", { count: "exact", head: true }),
      db.from("automation_policies").select("id", { count: "exact", head: true }).eq("enabled", true),
      db.from("automation_policies").select("id", { count: "exact", head: true }).eq("enabled", true).eq("mode", "auto_execute"),
      db.from("automation_policy_decisions").select("id", { count: "exact", head: true }).eq("decision", "allowed").eq("simulated", false),
      db.from("automation_policies").select("id", { count: "exact", head: true }).eq("breaker_state", "open"),
    ]);
    return {
      policies: all.count ?? 0,
      enabledPolicies: enabled.count ?? 0,
      autoExecutePolicies: auto.count ?? 0,
      automationAttempts: fired.count ?? 0,
      openBreakers: breakers.count ?? 0,
    };
  }

  return Object.freeze({
    readRuntimeState, setRuntimePosture,
    createPolicy, getPolicy, getPolicyByKey, listPolicies, updatePolicy, readConditions, replaceConditions,
    recordDecision, attachRunToDecision, listDecisions, countAttempts, counts,
  });
}

export const policyModel = createPolicyModel();
