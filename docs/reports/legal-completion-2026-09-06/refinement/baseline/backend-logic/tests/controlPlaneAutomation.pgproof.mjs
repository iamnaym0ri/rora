/**
 * Phase 5 live proofs — §114, conservative.
 *
 * Everything below runs inside ONE transaction that ends in ROLLBACK, so the
 * production database is read and exercised but never changed. Each oracle sits
 * inside its own SAVEPOINT, because a failed statement poisons a Postgres
 * transaction and every subsequent oracle would otherwise report "current
 * transaction is aborted" — which looks exactly like a refusal and would make
 * this file certify itself.
 *
 * ─── WHY EVERY ORACLE ASSERTS AN ACCEPTANCE TOO ─────────────────────────────
 *
 * A constraint that refuses everything passes a test that only checks refusals.
 * So each pair proves the constraint DISCRIMINATES: the invalid shape is
 * rejected AND the valid one is accepted. That is the difference between "the
 * database refused" and "the database refused for the reason we claim".
 */

import "dotenv/config";
import pg from "pg";

const { Client } = pg;
const results = [];
let passed = 0;
let failed = 0;

function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (ok) passed += 1; else failed += 1;
}

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

/** Run one statement inside a savepoint. Returns the SQLSTATE, or null on success. */
async function attempt(sql, params = []) {
  await client.query("SAVEPOINT oracle");
  try {
    await client.query(sql, params);
    await client.query("RELEASE SAVEPOINT oracle");
    return null;
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT oracle");
    return error.code || "unknown";
  }
}

/**
 * Refuse — for the RIGHT reason.
 *
 * The first run of this file taught the lesson the hard way: three oracles
 * "passed" while being refused with `23502` (not-null) and `42804` (datatype
 * mismatch) — my INSERT was simply malformed, and a malformed INSERT is
 * refused by every table in the database. A test that accepts any refusal
 * certifies nothing. So the expected SQLSTATE is now part of the claim:
 *
 *   23514  check_violation      — a CHECK refused the VALUE
 *   23505  unique_violation     — an index refused the DUPLICATE
 *   23502  not_null_violation   — a required column was absent
 *   23503  foreign_key_violation
 */
async function refuses(name, expected, sql, params = []) {
  const code = await attempt(sql, params);
  const ok = code === expected;
  record(name, ok,
    code === null ? "the database ACCEPTED a shape it must refuse"
      : ok ? `refused with ${code}` : `refused with ${code}, but the claim is about ${expected}`);
  return code;
}

async function accepts(name, sql, params = []) {
  const code = await attempt(sql, params);
  record(name, code === null, code === null ? "accepted" : `refused with ${code}`);
  return code;
}

async function main() {
  await client.connect();
  await client.query("BEGIN");

  // A real privileged account and a real Verse, so the foreign keys hold.
  const { rows: accounts } = await client.query(
    "SELECT id, tier FROM privileged_accounts WHERE tier IN ('root','admin') ORDER BY created_at LIMIT 1");
  const { rows: verses } = await client.query("SELECT verse_id FROM verses ORDER BY verse_id LIMIT 1");
  if (!accounts.length || !verses.length) {
    console.log("Cannot run: no privileged account or no Verse in this database.");
    process.exit(1);
  }
  const accountId = accounts[0].id;
  const verseId = verses[0].verse_id;

  // ── 1. §9/§10 — the run ledger's actor shape ──────────────────────
  //
  // The most important constraint in the phase. `observer` is absent from the
  // `actor_kind` vocabulary ENTIRELY, so the observer cannot form a valid run
  // actor shape at the database level rather than by application convention.

  await refuses("§10 — an OBSERVER run actor shape is unwritable", "23514",
    `INSERT INTO privileged_ops_runs (command_key, actor_kind, actor_account_id, actor_tier, scope, scope_hash, correlation_id, status)
     VALUES ('oracle', 'observer', NULL, NULL, '{}'::jsonb, 'h1', 'oracle-1', 'running')`);

  await refuses("§9 — an automation run carrying an operator account is unwritable", "23514",
    `INSERT INTO privileged_ops_runs (command_key, actor_kind, actor_account_id, actor_tier, automation_policy_id, automation_identity, scope, scope_hash, correlation_id, status)
     VALUES ('oracle', 'automation', $1, 'root', NULL, 'rora.automation.resident', '{}'::jsonb, 'h2', 'oracle-2', 'running')`,
    [accountId]);

  await refuses("§31 — an automation run carrying an execution intent is unwritable", "23514",
    `INSERT INTO privileged_ops_runs (command_key, actor_kind, actor_account_id, actor_tier, automation_policy_id, automation_identity, intent_id, scope, scope_hash, correlation_id, status)
     VALUES ('oracle', 'automation', NULL, NULL, 1, 'rora.automation.resident', 1, '{}'::jsonb, 'h3', 'oracle-3', 'running')`);

  await refuses("a human run with no account id is unwritable", "23514",
    `INSERT INTO privileged_ops_runs (command_key, actor_kind, actor_account_id, actor_tier, scope, scope_hash, correlation_id, status)
     VALUES ('oracle', 'privileged_account', NULL, NULL, '{}'::jsonb, 'h4', 'oracle-4', 'running')`);

  await accepts("…and an ordinary human run is still accepted",
    `INSERT INTO privileged_ops_runs (command_key, actor_kind, actor_account_id, actor_tier, scope, scope_hash, correlation_id, status)
     VALUES ('oracle', 'privileged_account', $1, 'root', '{}'::jsonb, 'h5', 'oracle-5', 'running')`,
    [accountId]);

  // ── 2. The automation policy store ────────────────────────────────

  await accepts("a policy can be written",
    `INSERT INTO automation_policies (id, policy_key, operation_id, scope_ref, mode, enabled, cooldown_seconds,
       max_attempts_per_incident, max_attempts_per_hour, max_consecutive_failures, description, created_by_account_id)
     VALUES (900001, 'oracle-policy', 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute', false,
       900, 2, 3, 2, 'oracle policy for the rolled-back constraint proof', $1)`, [accountId]);

  await refuses("§22 — an unknown policy mode is unwritable", "23514",
    `INSERT INTO automation_policies (id, policy_key, operation_id, scope_ref, mode, description, created_by_account_id)
     VALUES (900002, 'oracle-bad-mode', 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'do_whatever',
       'oracle policy for the rolled-back constraint proof', $1)`,
    [accountId]);

  await refuses("§21 — a condition kind outside the closed vocabulary is unwritable", "23514",
    `INSERT INTO automation_policy_conditions (policy_id, condition_kind, params, position)
     VALUES (900001, 'model_confidence_above', '{"value":0.99}'::jsonb, 0)`);

  await accepts("…and a declared condition kind is accepted",
    `INSERT INTO automation_policy_conditions (policy_id, condition_kind, params, position)
     VALUES (900001, 'job_error_count_above', '{"threshold":10}'::jsonb, 0)`);

  // ── 3. §69/§70 — the idempotency index ────────────────────────────

  await accepts("an ALLOWED decision can be recorded",
    `INSERT INTO automation_policy_decisions (policy_id, policy_key, policy_version, operation_id, scope_ref, mode,
       decision, reason, fingerprint, simulated)
     VALUES (900001, 'oracle-policy', 1, 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute',
       'allowed', 'all_conditions_satisfied', 'oracle-fingerprint-aaaa', false)`);

  await refuses("§70 — a SECOND allowed decision for the same fingerprint is unwritable", "23505",
    `INSERT INTO automation_policy_decisions (policy_id, policy_key, policy_version, operation_id, scope_ref, mode,
       decision, reason, fingerprint, simulated)
     VALUES (900001, 'oracle-policy', 1, 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute',
       'allowed', 'all_conditions_satisfied', 'oracle-fingerprint-aaaa', false)`);

  await accepts("…but a SIMULATED decision for the same fingerprint is fine",
    `INSERT INTO automation_policy_decisions (policy_id, policy_key, policy_version, operation_id, scope_ref, mode,
       decision, reason, fingerprint, simulated)
     VALUES (900001, 'oracle-policy', 1, 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute',
       'allowed', 'all_conditions_satisfied', 'oracle-fingerprint-aaaa', true)`);

  await accepts("…and so is a DENIED decision, which must be recorded every time",
    `INSERT INTO automation_policy_decisions (policy_id, policy_key, policy_version, operation_id, scope_ref, mode,
       decision, reason, fingerprint, simulated)
     VALUES (900001, 'oracle-policy', 1, 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute',
       'cooldown', 'cooldown_has_not_elapsed', 'oracle-fingerprint-aaaa', false)`);

  await refuses("a decision outside the closed decision vocabulary is unwritable", "23514",
    `INSERT INTO automation_policy_decisions (policy_id, policy_key, policy_version, operation_id, scope_ref, mode,
       decision, reason, fingerprint, simulated)
     VALUES (900001, 'oracle-policy', 1, 'ops.embed_jobs.retry_failed', 'system:worker.embed', 'auto_execute',
       'seemed_like_a_good_idea', 'x', 'oracle-fingerprint-bbbb', false)`);

  // ── 4. §64 — the global posture defaults to PAUSED ────────────────

  const { rows: posture } = await client.query(
    "SELECT column_default FROM information_schema.columns WHERE table_name = 'automation_runtime_state' AND column_name = 'posture'");
  record("§64 — the stored posture DEFAULTS to paused",
    /paused/.test(posture[0]?.column_default || ""),
    `default is ${posture[0]?.column_default}`);

  const { rows: live } = await client.query("SELECT posture, paused_reason FROM automation_runtime_state WHERE id = 1");
  record("§114 — automation is DISABLED in production right now",
    live.length === 0 || live[0].posture !== "enabled",
    live.length === 0 ? "no runtime row exists, which reads as paused" : `posture is ${live[0].posture}`);

  const { rows: armed } = await client.query(
    "SELECT count(*)::int AS n FROM automation_policies WHERE enabled = true AND mode = 'auto_execute'");
  record("§114 — no auto-execute policy is armed in production",
    armed[0].n === 0, `${armed[0].n} armed auto-execute policies`);

  // ── 5. Incidents ──────────────────────────────────────────────────

  await accepts("an incident can be declared",
    `INSERT INTO platform_incidents (id, correlation_key, title, state, severity, severity_basis, origin, primary_system_id, affected_systems, detected_at)
     VALUES ('00000000-0000-4000-8000-000000000001', 'oracle:worker.embed:job_backlog', 'oracle incident',
       'declared', 'high', 'deterministic', 'anomaly_promotion', 'worker.embed', '["worker.embed"]'::jsonb, now())`);

  await refuses("§13 — an incident state outside the closed vocabulary is unwritable", "23514",
    `INSERT INTO platform_incidents (id, correlation_key, title, state, severity, severity_basis, origin, primary_system_id, affected_systems, detected_at)
     VALUES ('00000000-0000-4000-8000-000000000002', 'oracle:x:y', 'oracle', 'triage', 'high', 'deterministic',
       'anomaly_promotion', 'worker.embed', '["worker.embed"]'::jsonb, now())`);

  await refuses("§18 — a SECOND open incident for the same correlation key is unwritable", "23505",
    `INSERT INTO platform_incidents (id, correlation_key, title, state, severity, severity_basis, origin, primary_system_id, affected_systems, detected_at)
     VALUES ('00000000-0000-4000-8000-000000000003', 'oracle:worker.embed:job_backlog', 'duplicate',
       'declared', 'high', 'deterministic', 'anomaly_promotion', 'worker.embed', '["worker.embed"]'::jsonb, now())`);

  await accepts("…but a CLOSED incident frees the key for the next occurrence",
    `INSERT INTO platform_incidents (id, correlation_key, title, state, severity, severity_basis, origin, primary_system_id, affected_systems, detected_at, resolved_at, closed_at)
     VALUES ('00000000-0000-4000-8000-000000000004', 'oracle:worker.embed:job_backlog', 'previous occurrence',
       'closed', 'high', 'deterministic', 'anomaly_promotion', 'worker.embed', '["worker.embed"]'::jsonb, now(), now(), now())`);

  await accepts("a timeline entry can be appended",
    `INSERT INTO platform_incident_events (incident_id, event_type, actor_kind, summary)
     VALUES ('00000000-0000-4000-8000-000000000001', 'incident_declared', 'automation', 'oracle')`);

  // §16 — the timeline is append-only, and that is a GRANT, not a convention.
  const { rows: grants } = await client.query(
    `SELECT privilege_type FROM information_schema.role_table_grants
     WHERE table_name = 'platform_incident_events' AND grantee = 'service_role'`);
  const held = grants.map((row) => row.privilege_type).sort();
  record("§16 — the timeline grants SELECT and INSERT only",
    held.includes("SELECT") && held.includes("INSERT") && !held.includes("UPDATE") && !held.includes("DELETE"),
    `service_role holds ${held.join(", ")}`);

  // ── 6. Containment ────────────────────────────────────────────────

  // Read the owner-governed columns BEFORE containment, so the comparison below
  // is a real before/after rather than a tautology.
  const { rows: verseBefore } = await client.query(
    "SELECT visibility, status FROM verses WHERE verse_id = $1", [verseId]);

  await accepts("a Verse can be contained",
    `INSERT INTO verse_platform_containment (verse_id, state, reason, applied_by_account_id, applied_by_tier)
     VALUES ($1, 'quarantined', 'oracle containment reason', $2, 'root')`, [verseId, accountId]);

  await refuses("§50 — `normal` is not a storable containment state", "23514",
    `INSERT INTO verse_platform_containment (verse_id, state, reason, applied_by_account_id, applied_by_tier)
     VALUES ($1, 'normal', 'oracle containment reason', $2, 'root')`, [verseId + 1, accountId]);

  await refuses("containment requires a real reason, not an empty string", "23514",
    `INSERT INTO verse_platform_containment (verse_id, state, reason, applied_by_account_id, applied_by_tier)
     VALUES ($1, 'restricted', '   ', $2, 'root')`, [verseId + 1, accountId]);

  await refuses("§53 — a mod may not be recorded as the author of containment", "23514",
    `INSERT INTO verse_platform_containment (verse_id, state, reason, applied_by_account_id, applied_by_tier)
     VALUES ($1, 'restricted', 'oracle containment reason', $2, 'mod')`, [verseId + 1, accountId]);

  // §49/§52 — the load-bearing claim: containment did not touch the Verse.
  const { rows: verseAfter } = await client.query(
    "SELECT visibility, status FROM verses WHERE verse_id = $1", [verseId]);
  record("§49 — containing a Verse changed nothing the owner governs",
    verseAfter[0].visibility === verseBefore[0].visibility && verseAfter[0].status === verseBefore[0].status,
    `visibility=${verseAfter[0].visibility} status=${verseAfter[0].status}`);

  // ── 7. Closure — every new relation is service-only ───────────────

  const NEW_TABLES = [
    "automation_policies", "automation_policy_conditions", "automation_policy_decisions",
    "automation_runtime_state", "platform_incidents", "platform_incident_events",
    "verse_platform_containment", "verse_platform_containment_events",
  ];
  const { rows: exposure } = await client.query(
    `SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants
     WHERE table_name = ANY($1) AND grantee IN ('anon','authenticated')`, [NEW_TABLES]);
  record("§94 — no Phase 5 relation is reachable by anon or authenticated",
    exposure.length === 0, exposure.length ? JSON.stringify(exposure.slice(0, 5)) : "zero grants");

  const { rows: rls } = await client.query(
    `SELECT relname, relrowsecurity FROM pg_class WHERE relname = ANY($1) AND relkind = 'r'`, [NEW_TABLES]);
  record("§94 — every Phase 5 relation has RLS enabled",
    rls.length === NEW_TABLES.length && rls.every((row) => row.relrowsecurity),
    rls.filter((row) => !row.relrowsecurity).map((row) => row.relname).join(", ") || `${rls.length}/${NEW_TABLES.length}`);

  const { rows: policies } = await client.query(
    `SELECT tablename, policyname FROM pg_policies WHERE tablename = ANY($1)`, [NEW_TABLES]);
  record("§94 — and zero RLS policies, so no role but service_role reads them",
    policies.length === 0, policies.map((row) => `${row.tablename}.${row.policyname}`).join(", ") || "none");

  await client.query("ROLLBACK");
  await client.end();

  console.log("\n=== Phase 5 live proofs (all inside one rolled-back transaction) ===\n");
  for (const entry of results) {
    console.log(`  [${entry.ok ? "+" : "X"}] ${entry.name}${entry.detail ? ` — ${entry.detail}` : ""}`);
  }
  console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(async (error) => {
  console.error("Live proof harness failed:", error.message);
  try { await client.query("ROLLBACK"); await client.end(); } catch { /* already closed */ }
  process.exit(1);
});
