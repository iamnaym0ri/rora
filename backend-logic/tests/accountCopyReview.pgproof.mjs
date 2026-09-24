// ACCOUNT COPY REVIEW — the whole deletion path, on a real Postgres (A4R, R2).
//
//   RORA_PROOF_DATABASE_URL=postgres://... node tests/accountCopyReview.pgproof.mjs
//
// The defect this proves repaired: `purge_account_database_v2` refuses without
// a current row in `account_copy_reviews`, and NOTHING could write that row —
// not a route, not an admin surface, not a script, only test fixtures. Every
// real deletion scheduled, locked the person out, and then failed at the
// database phase forever, against a Terms promise of 30 days.
//
// What is proved here, in order:
//   · a due request with NO review is refused, and the refusal is the same one
//     production hit;
//   · the review cannot be recorded by an actor the privilege model does not
//     name — wrong account, wrong tier, expired task, another subject;
//   · it cannot be recorded without a decision: no outcome, no reason, no
//     evidence reference, no policy hash, no backdated review date;
//   · `copies_outstanding` RECORDS the review and leaves the purge blocked;
//   · `copies_cleared` lets the purge run, and EVERY manifest table is then
//     clear of that user;
//   · the audit row the review writes does not itself become a staff-record
//     erasure candidate — which would block the very purge it permits;
//   · and the backend's own runtime identity can use all of it (D-066).
//
// One transaction. Synthetic rows only. Rolled back at the end.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import pg from "pg";

import { flattenManifest, DISPOSITION } from "../roraArch/contracts/accountDeletion.js";

const url = process.env.RORA_PROOF_DATABASE_URL;
if (!url) throw new Error("RORA_PROOF_DATABASE_URL=postgres://… is required (an isolated schema database, never production)");
if (url.includes("rora-data-vps")) throw new Error("this proof refuses the production host");

const db = new pg.Client({ connectionString: url, application_name: "rora_copy_review_proof" });
await db.connect();
const sql = async (t, p = []) => (await db.query(t, p)).rows;
const one = async (t, p = []) => (await sql(t, p))[0];
const num = async (t, p = []) => Number((await one(t, p)).n);

const MANIFEST = JSON.stringify(flattenManifest());
const U = 910001;            // the departing account
const OTHER = 910002;        // an unrelated account, to own a mis-targeted task
const VERSE = 910041;
const SUB = 910201;
const POLICY_SHA = createHash("sha256").update("A4R proof policy text").digest("hex");

const checks = [];
let failures = 0;
async function check(name, run) {
  await db.query("SAVEPOINT c");
  try { await run(); await db.query("RELEASE SAVEPOINT c"); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (error) {
    await db.query("ROLLBACK TO SAVEPOINT c");
    failures += 1; checks.push({ name, ok: false, message: error.message });
    process.stdout.write(`FAIL ${name}\n     ${error.message}\n`);
  }
}

/** Run something that must be refused, and return the refusal. */
async function refused(text, params, pattern) {
  await db.query("SAVEPOINT r");
  let error = null;
  try { await db.query(text, params); } catch (e) { error = e; }
  await db.query("ROLLBACK TO SAVEPOINT r");
  assert.ok(error, `expected a refusal matching ${pattern}, got none`);
  assert.match(String(error.message), pattern, `refusal was: ${error.message}`);
  return String(error.message);
}

const RECORD = "SELECT record_account_copy_review_v1($1,$2,$3,$4::jsonb) r";
const decision = (over = {}) => JSON.stringify({
  outcome: "copies_cleared",
  reason: "stores covered: proof fixture · ownership basis: proof · third-party copies: none",
  evidenceReference: "A4R proof: restricted operational store, synthetic case",
  nextReviewAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
  policySha256: POLICY_SHA,
  ...over,
});

let request, claim, actor, task;

try {
  await db.query("BEGIN");

  // ── Fixture ────────────────────────────────────────────────────────────────
  await sql(`INSERT INTO rora(id,username,name,email,password,birth_date) VALUES
    ($1,'a4r-departing','A4R Subject','a4r-subject@example.invalid','hash','2000-01-01'),
    ($2,'a4r-other','A4R Other','a4r-other@example.invalid','hash','2000-01-01')`, [U, OTHER]);
  await sql(`INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,compiled_payload,slug)
             VALUES($1,$2,false,'active','public','{}','a4r-fixture')`, [VERSE, U]);
  await sql("INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id) VALUES($1,$2,'aesthetics',$3)", [SUB, U, VERSE]);
  await sql(`INSERT INTO verse_member_first_join(verse_id,user_id,first_joined_at,source)
             VALUES($1,$2,now()-interval '20 days','backfill_membership_created_at')`, [VERSE, U]);
  await sql("INSERT INTO notifications(user_id,type,message) VALUES($1,'a4r','fixture')", [U]);
  await sql(`INSERT INTO rora_main_settings(user_id,settings) VALUES($1,'{"a4r":true}')`, [U]);
  await sql(`INSERT INTO privacy_choices(user_id,choices) VALUES($1,'{"a4r":true}')`, [U]);

  actor = (await one(`INSERT INTO privileged_accounts(username,password_hash,totp_secret,tier,status)
                      VALUES('a4r-root','h','t','root','active') RETURNING id`)).id;
  const modActor = (await one(`INSERT INTO privileged_accounts(username,password_hash,totp_secret,tier,status)
                               VALUES('a4r-mod','h','t','mod','active') RETURNING id`)).id;
  task = (await one(`SELECT create_legal_admin_task_v1($1,'privacy_request',$2,NULL,'a4r:proof-case','a4r:identity-review',now()+interval '2 hours') id`, [actor, U])).id;
  const otherTask = (await one(`SELECT create_legal_admin_task_v1($1,'privacy_request',$2,NULL,'a4r:other-case','a4r:identity-review',now()+interval '2 hours') id`, [actor, OTHER])).id;
  const expiredTask = (await one(`SELECT create_legal_admin_task_v1($1,'privacy_request',$2,NULL,'a4r:expired-case','a4r:identity-review',now()+interval '1 hour') id`, [actor, U])).id;
  await sql("UPDATE legal_admin_tasks SET created_at=now()-interval '3 hours', expires_at=now()-interval '1 minute' WHERE id=$1", [expiredTask]);

  // ── The request, and the claim that production hits ────────────────────────
  request = await one("SELECT * FROM request_account_deletion_v2($1,NULL,'a4r_proof',NULL)", [U]);
  await sql(`UPDATE account_deletion_requests SET requested_at=requested_at-interval '30 days 1 second',
             purge_after=purge_after-interval '30 days 1 second' WHERE id=$1`, [request.id]);

  await check("the claim SUCCEEDS on a due request — the refusal is not in claim_account_purge_v2", async () => {
    claim = await one("SELECT * FROM claim_account_purge_v2($1)", [request.id]);
    assert.ok(claim, "the request was not claimed");
    assert.equal(claim.status, "purging");
    assert.ok(claim.claim_token, "no claim token was issued");
    assert.equal(Number(claim.attempts), 1, "the claim burns an attempt");
  });
  for (const step of ["media", "derived_data", "retained_copies"]) {
    await sql("SELECT record_account_cleanup_step_v2($1,$2,$3,NULL)", [request.id, claim.claim_token, step]);
  }

  await check("with NO review the purge refuses, exactly as production does", async () => {
    await refused("SELECT purge_account_database_v2($1,$2,$3::jsonb,NULL)",
      [request.id, claim.claim_token, MANIFEST], /copy_review_required/);
    assert.equal(await num("SELECT count(*)::int n FROM rora WHERE id=$1", [U]), 1, "the account was erased anyway");
  });

  // ── The review surface refuses an unauthorised actor ───────────────────────
  await check("only a root account may even hold a privacy_request task", async () => {
    // The privilege model refuses a non-root actor one step earlier: it cannot
    // be issued the task at all, so there is no non-root holder to test against.
    await refused(`SELECT create_legal_admin_task_v1($1,'privacy_request',$2,NULL,'a4r:mod-case','a4r:identity',now()+interval '2 hours')`,
      [modActor, U], /task_actor_not_authorized/);
  });

  await check("an actor the privilege model does not name cannot record a review", async () => {
    // A privileged account that does not hold this task.
    await refused(RECORD, [task, modActor, request.id, decision()], /legal_task_not_authorized/);
    // The holder, demoted out of root tier while still holding it.
    await db.query("SAVEPOINT d");
    await sql("UPDATE privileged_accounts SET tier='admin' WHERE id=$1", [actor]);
    await refused(RECORD, [task, actor, request.id, decision()], /legal_task_not_authorized/);
    await db.query("ROLLBACK TO SAVEPOINT d");
    // An expired task.
    await refused(RECORD, [expiredTask, actor, request.id, decision()], /legal_task_not_authorized/);
    // A task about somebody else entirely.
    await refused(RECORD, [otherTask, actor, request.id, decision()], /legal_task_not_authorized/);
    // A suspended root account holding a valid task.
    await db.query("SAVEPOINT s");
    await sql("UPDATE privileged_accounts SET status='suspended' WHERE id=$1", [actor]);
    await refused(RECORD, [task, actor, request.id, decision()], /legal_task_not_authorized/);
    await db.query("ROLLBACK TO SAVEPOINT s");
    assert.equal(await num("SELECT count(*)::int n FROM account_copy_reviews WHERE request_id=$1", [request.id]), 0);
  });

  await check("a closed task cannot be reused to record a review", async () => {
    await db.query("SAVEPOINT s");
    await sql("UPDATE legal_admin_tasks SET closed_at=now() WHERE id=$1", [task]);
    await refused(RECORD, [task, actor, request.id, decision()], /legal_task_not_authorized/);
    await db.query("ROLLBACK TO SAVEPOINT s");
  });

  // ── It cannot be recorded without a decision ───────────────────────────────
  await check("there is no way to omit a decision into an approval", async () => {
    await refused(RECORD, [task, actor, request.id, decision({ outcome: undefined })], /copy_review_outcome_required/);
    await refused(RECORD, [task, actor, request.id, decision({ outcome: "looks_fine" })], /copy_review_outcome_required/);
    await refused(RECORD, [task, actor, request.id, decision({ reason: "   " })], /copy_review_reason_required/);
    await refused(RECORD, [task, actor, request.id, decision({ evidenceReference: "" })], /copy_review_evidence_required/);
    await refused(RECORD, [task, actor, request.id, decision({ policySha256: "not-a-hash" })], /copy_review_policy_hash_required/);
    await refused(RECORD, [task, actor, request.id, decision({ policySha256: undefined })], /copy_review_policy_hash_required/);
    await refused(RECORD, [task, actor, request.id, decision({ nextReviewAt: undefined })], /copy_review_next_review_at_required/);
    await refused(RECORD, [task, actor, request.id, decision({ nextReviewAt: "whenever" })], /copy_review_next_review_at_required/);
    await refused(RECORD, [task, actor, request.id, decision({ nextReviewAt: new Date(Date.now() - 1000).toISOString() })],
      /copy_review_next_review_at_must_be_future/);
    await refused(RECORD, [task, actor, request.id, decision({ exceptions: { not: "an array" } })], /copy_review_exceptions_must_be_array/);
    assert.equal(await num("SELECT count(*)::int n FROM account_copy_reviews WHERE request_id=$1", [request.id]), 0);
  });

  // ── "I looked, and it is not done" ─────────────────────────────────────────
  await check("copies_outstanding records the review and leaves the purge blocked", async () => {
    await db.query("SAVEPOINT s");
    const result = (await one(RECORD, [task, actor, request.id,
      decision({ outcome: "copies_outstanding", reason: "a provider copy is still outstanding; action requested, not yet confirmed" })])).r;
    assert.equal(result.outcome, "copies_outstanding");
    assert.equal(result.purgeUnblocked, false);
    const row = await one("SELECT * FROM account_copy_reviews WHERE request_id=$1", [request.id]);
    assert.equal(row.inventory_complete, false);
    assert.equal(row.copy_actions_complete, false);
    assert.equal(row.outcome, "copies_outstanding");
    assert.ok(row.reason.length > 0);
    await refused("SELECT purge_account_database_v2($1,$2,$3::jsonb,NULL)",
      [request.id, claim.claim_token, MANIFEST], /copy_review_required/);
    await db.query("ROLLBACK TO SAVEPOINT s");
  });

  await check("a cancelled or already purged request has nothing to attest to", async () => {
    await db.query("SAVEPOINT s");
    await sql("UPDATE account_deletion_requests SET status='cancelled' WHERE id=$1", [request.id]);
    await refused(RECORD, [task, actor, request.id, decision()], /deletion_request_not_open/);
    await db.query("ROLLBACK TO SAVEPOINT s");
    await refused(RECORD, [task, actor, 99_999_999, decision()], /deletion_request_not_found/);
  });

  // ── The path the operator will actually walk ───────────────────────────────
  await check("the review is recorded as a complete decision record", async () => {
    const result = (await one(RECORD, [task, actor, request.id, decision()])).r;
    assert.equal(result.outcome, "copies_cleared");
    assert.equal(result.purgeUnblocked, true);
    const row = await one("SELECT * FROM account_copy_reviews WHERE request_id=$1", [request.id]);
    assert.equal(row.inventory_complete, true);
    assert.equal(row.copy_actions_complete, true);
    assert.equal(row.reviewed_by_account_id, actor, "the reviewer is not recorded");
    assert.equal(row.review_task_id, task, "the authority is not recorded");
    assert.equal(row.outcome, "copies_cleared");
    assert.equal(row.policy_sha256, POLICY_SHA, "the signed policy text is not named");
    assert.ok(row.reason.length > 0 && row.evidence_reference.length > 0);
    assert.ok(Date.parse(row.next_review_at) > Date.parse(row.reviewed_at));
  });

  await check("the audit row names the act and not the person, so it cannot block the purge it permits", async () => {
    const audit = await one("SELECT * FROM privilege_audit_log WHERE action_type='account_copy_review' ORDER BY created_at DESC LIMIT 1");
    assert.ok(audit, "no audit row was written");
    assert.equal(audit.actor_account_id, actor);
    assert.equal(audit.actor_tier, "root");
    assert.equal(audit.target_type, "platform");
    assert.equal(audit.target_id, task);
    const text = JSON.stringify(audit.payload) + String(audit.scope_ref ?? "") + String(audit.target_id ?? "");
    for (const identifier of [String(U), "a4r-departing", "a4r-subject@example.invalid", "A4R Subject"]) {
      assert.ok(!text.includes(identifier), `the audit row carries ${identifier}`);
    }
    // The real consequence: the staff-record gate still passes with it present.
    await db.query("SELECT assert_admin_erasure_ready_v1($1,$2,$3)", [request.id, claim.claim_token, "a4r-subject@example.invalid"]);
  });

  // ── The whole point ────────────────────────────────────────────────────────
  let report;
  await check("the purge now runs, and returns its per-table report", async () => {
    report = (await one("SELECT purge_account_database_v2($1,$2,$3::jsonb,NULL) r", [request.id, claim.claim_token, MANIFEST])).r;
    assert.ok(Array.isArray(report) && report.length > 0, "no per-table report was returned");
    const cleared = report.filter((entry) => Number(entry.rows) > 0).map((entry) => entry.table);
    for (const table of ["verse_member_first_join", "notifications", "rora_main_settings"]) {
      assert.ok(cleared.includes(table), `${table} is missing from the report`);
    }
    for (const entry of report) {
      assert.equal(typeof entry.table, "string");
      assert.equal(typeof entry.column, "string");
      assert.equal(typeof entry.rows, "number");
      assert.deepEqual(Object.keys(entry).sort(), ["column", "rows", "table"], "the report carries a field that is not a name or a count");
    }
  });

  await check("EVERY manifest table is clear of that user", async () => {
    assert.equal(await num("SELECT count(*)::int n FROM rora WHERE id=$1", [U]), 0, "the account row survived");
    const survivors = [];
    for (const entry of flattenManifest()) {
      if (entry.disposition === DISPOSITION.CASCADE) continue;
      const exists = await one(
        "SELECT to_regclass('public.'||$1) t, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND column_name=$2) c",
        [entry.table, entry.column]);
      if (!exists.t || !exists.c) continue;
      const n = await num(`SELECT count(*)::int n FROM public."${entry.table}" WHERE "${entry.column}"=$1`, [U]);
      if (n > 0) survivors.push(`${entry.table}.${entry.column} → ${n}`);
    }
    assert.deepEqual(survivors, [], `rows referencing the deleted account SURVIVED:\n  ${survivors.join("\n  ")}`);
  });

  await check("the decision record outlives the account, and carries no account identifier", async () => {
    await sql("SELECT record_account_cleanup_step_v2($1,$2,'database',NULL)", [request.id, claim.claim_token]);
    await sql("SELECT record_account_cleanup_step_v2($1,$2,'sessions',NULL)", [request.id, claim.claim_token]);
    await sql("SELECT finish_account_purge_v2($1,$2)", [request.id, claim.claim_token]);
    const finished = await one("SELECT * FROM account_deletion_requests WHERE id=$1", [request.id]);
    assert.equal(finished.status, "purged");
    assert.equal(finished.cleanup_user_id, null, "the request kept the account id");
    const row = await one("SELECT * FROM account_copy_reviews WHERE request_id=$1", [request.id]);
    assert.ok(row, "the attestation was discarded with the account");
    assert.equal(row.outcome, "copies_cleared");
    assert.ok(!`${row.reason}${row.evidence_reference}`.includes("a4r-subject@example.invalid"));
    assert.equal(await num("SELECT count(*)::int n FROM account_erasure_ledger WHERE user_id=$1", [U]), 1);
  });

  // ── D-066: the backend's own identity, not the one that ran the migration ──
  await check("the backend's runtime identity can read the decision record and execute the recorder (D-066)", async () => {
    await db.query("SAVEPOINT role");
    await db.query("SET LOCAL ROLE service_role");
    const seen = await one(`SELECT current_user u,
      (SELECT count(*)::int FROM account_copy_reviews) n,
      has_function_privilege('record_account_copy_review_v1(uuid,uuid,bigint,jsonb)','EXECUTE') x`);
    assert.equal(seen.u, "service_role");
    assert.ok(seen.n >= 1, "service_role cannot read the review it must gate on");
    assert.equal(seen.x, true, "service_role cannot execute the recorder");
    const cols = await sql(`SELECT reviewed_by_account_id, review_task_id, outcome, reason, policy_sha256
                            FROM account_copy_reviews WHERE request_id=$1`, [request.id]);
    assert.equal(cols.length, 1, "service_role cannot read the new columns");
    await db.query("ROLLBACK TO SAVEPOINT role");
  });

  await check("anon and authenticated can do neither", async () => {
    for (const role of ["anon", "authenticated"]) {
      await db.query("SAVEPOINT role");
      await db.query(`SET LOCAL ROLE ${role}`);
      const can = await one("SELECT has_function_privilege('record_account_copy_review_v1(uuid,uuid,bigint,jsonb)','EXECUTE') x, has_table_privilege('account_copy_reviews','SELECT') s");
      assert.equal(can.x, false, `${role} can execute the recorder`);
      assert.equal(can.s, false, `${role} can read the reviews`);
      await db.query("ROLLBACK TO SAVEPOINT role");
    }
  });

  await db.query("ROLLBACK");
} finally {
  await db.end();
  const out = process.env.RORA_PROOF_EVIDENCE_FILE;
  if (out) writeFileSync(out, JSON.stringify({ environment: "isolated schema database, synthetic rows, rolled back", checks }, null, 2) + "\n");
  process.stdout.write(`\n${checks.filter((c) => c.ok).length}/${checks.length} checks passed\n`);
  process.exitCode = failures > 0 ? 1 : 0;
}
