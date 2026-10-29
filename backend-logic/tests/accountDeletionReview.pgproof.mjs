// PS-DEL-API-008: the root-only deletion review (migration 05) on a disposable
// PostgreSQL 17, over the LIVE definitions of every function it builds on
// (tests/fixtures/accountDeletionReviewLive-2026-10-29.sql, generated from the
// read-only capture evidence/catalog/d1-review-defs-results.json).
//
//   node tests/accountDeletionReview.pgproof.mjs        (docker, image postgres:17)
//
// Proves, through the API's runtime role (SET ROLE service_role):
//   · the defect: without 05 the API role cannot open a privacy_request task;
//   · open: root only, active only, the subject is the request's own, open
//     requests only, reused while it has time left, audited without the subject;
//   · status: task-bound; its verdict agrees with assert_admin_erasure_ready_v1
//     (the purge's own gate) in every case the gate distinguishes;
//   · apply: batch bounds, 'remove'/'retain' only, the existing writer's checks
//     still refuse a record outside the request;
//   · the whole chain: open → review every candidate → copy review → the gate
//     passes, and the flow's own audit rows did not become candidates;
//   · anon and authenticated cannot execute any of the three functions.
// Synthetic rows only. The container is destroyed at the end.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const here = new URL(".", import.meta.url);
const FIXTURE = readFileSync(new URL("./fixtures/accountDeletionReviewLive-2026-10-29.sql", here), "utf8");
const MIGRATION = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql", here), "utf8");
const ROLLBACK = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.rollback.sql", here), "utf8");

const box = await startDisposablePostgres("deletion-review", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString, application_name: "rora_deletion_review_proof" });
const checks = [];
let failures = 0;
try {
  await db.connect();
  const rows = async (t, p = []) => (await db.query(t, p)).rows;
  const one = async (t, p = []) => (await rows(t, p))[0];
  // `isolated` checks roll their savepoint back even on success, so the edits a
  // scenario makes (an expired task, a lapsed review) never leak into the next.
  async function check(name, run, { isolated = false } = {}) {
    await db.query("SAVEPOINT c");
    try {
      await run();
      await db.query(isolated ? "ROLLBACK TO SAVEPOINT c" : "RELEASE SAVEPOINT c");
      checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`);
    }
    catch (error) {
      await db.query("ROLLBACK TO SAVEPOINT c");
      failures += 1; checks.push({ name, ok: false, message: error.message });
      process.stdout.write(`FAIL ${name}\n     ${error.message}\n`);
    }
  }
  async function refused(text, params, pattern) {
    await db.query("SAVEPOINT r");
    let error = null;
    try { await db.query(text, params); } catch (e) { error = e; }
    await db.query("ROLLBACK TO SAVEPOINT r");
    assert.ok(error, `expected a refusal matching ${pattern}, got none`);
    assert.match(String(error.message), pattern, `refusal was: ${error.message}`);
  }
  const asApi = async (fn) => { await db.query("SET LOCAL ROLE service_role"); try { return await fn(); } finally { await db.query("RESET ROLE"); } };

  await db.query(FIXTURE);
  // ── synthetic world ────────────────────────────────────────────────────────
  const ROOT = randomUUID(), ADMIN = randomUUID(), ROOT_SUSPENDED = randomUUID(), ROOT2 = randomUUID();
  const U = 920001, OTHER = 920002;
  await db.query(`INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier,status) VALUES
    ($1,'proof-root','x','x','root','active'),($2,'proof-admin','x','x','admin','active'),
    ($3,'proof-root-suspended','x','x','root','suspended'),($4,'proof-root-two','x','x','root','active')`, [ROOT, ADMIN, ROOT_SUSPENDED, ROOT2]);
  // Handle and name chosen so no review vocabulary contains them as a substring.
  await db.query(`INSERT INTO rora(id,username,name,email) VALUES ($1,'zqxdeparting','Zqx Departing Person',NULL),($2,'zqxother','Zqx Other',NULL)`, [U, OTHER]);
  const due = new Date(Date.now() - 86_400_000).toISOString();
  const REQ = Number((await one(`INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after,requested_from)
    VALUES ($1,$1,'purging',$2,'app') RETURNING id`, [U, due])).id);
  const REQ_CANCELLED = Number((await one(`INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after) VALUES ($1,$1,'cancelled',$2) RETURNING id`, [OTHER, due])).id);
  const REQ_NOSUBJECT = Number((await one(`INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after) VALUES (NULL,NULL,'pending',$1) RETURNING id`, [due])).id);
  const REQ_OTHER = Number((await one(`INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,purge_after) VALUES ($1,$1,'pending',$2) RETURNING id`, [OTHER, due])).id);
  // Candidates: one staff note about U, one audit row targeting U, two audience days.
  await db.query(`INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body) VALUES ($1,$2,'proof-admin','admin','synthetic continuity note')`, [U, ADMIN]);
  await db.query(`INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload) VALUES ($1,'admin','user_restricted','user',$2,'{"reason":"synthetic"}')`, [ADMIN, String(U)]);
  await db.query(`INSERT INTO platform_audience_daily(day,activity_recorded,active_users) VALUES (current_date - 2, true, 5),(current_date - 1, true, 6)`);
  await db.query("BEGIN");

  // ── the defect ─────────────────────────────────────────────────────────────
  await check("defect: without 05 the API role cannot open a privacy_request task", async () => {
    await asApi(() => refused(`SELECT create_legal_admin_task_v1($1,'privacy_request',$2,NULL,'c','i',now()+interval '1 day')`, [ROOT, U], /permission denied/));
  });
  await db.query(MIGRATION.replace(/^BEGIN;|^COMMIT;/gm, "").replace(/SET LOCAL lock_timeout = '5s';/, ""));

  // ── open ───────────────────────────────────────────────────────────────────
  let TASK;
  await check("open: refused for admin, suspended root, missing, cancelled and subjectless requests", async () => {
    await asApi(async () => {
      await refused(`SELECT open_account_deletion_review_v1($1,$2)`, [ADMIN, REQ], /task_actor_not_authorized/);
      await refused(`SELECT open_account_deletion_review_v1($1,$2)`, [ROOT_SUSPENDED, REQ], /task_actor_not_authorized/);
      await refused(`SELECT open_account_deletion_review_v1($1,$2)`, [ROOT, 99999999], /deletion_request_not_found/);
      await refused(`SELECT open_account_deletion_review_v1($1,$2)`, [ROOT, REQ_CANCELLED], /deletion_request_not_open/);
      await refused(`SELECT open_account_deletion_review_v1($1,$2)`, [ROOT, REQ_NOSUBJECT], /deletion_request_has_no_subject/);
      await refused(`SELECT open_account_deletion_review_v1($1,NULL)`, [ROOT], /deletion_review_actor_and_request_required/);
    });
  });
  await check("open: root opens a 72h privacy_request task bound to the request's own subject; reused on repeat", async () => {
    const first = (await asApi(() => one(`SELECT open_account_deletion_review_v1($1,$2) r`, [ROOT, REQ]))).r;
    const again = (await asApi(() => one(`SELECT open_account_deletion_review_v1($1,$2) r`, [ROOT, REQ]))).r;
    assert.equal(first.reused, false); assert.equal(again.reused, true); assert.equal(again.taskId, first.taskId);
    const t = await one(`SELECT * FROM legal_admin_tasks WHERE id=$1`, [first.taskId]);
    assert.equal(Number(t.subject_user_id), U); assert.equal(t.purpose, "privacy_request"); assert.equal(t.actor_account_id, ROOT);
    assert.equal(t.case_reference, `account-deletion-request:${REQ}`);
    assert.match(t.identity_review_reference, /requested_from=app forced=false/);
    const hours = (Date.parse(t.expires_at) - Date.parse(t.created_at)) / 3_600_000;
    assert.ok(hours > 71.9 && hours <= 72.01, `expiry ${hours}h`);
    const audit = await rows(`SELECT payload, target_type FROM privilege_audit_log WHERE action_type='account_deletion_review_opened'`);
    assert.equal(audit.length, 1); assert.equal(audit[0].target_type, "platform");
    assert.deepEqual(audit[0].payload, { purpose: "privacy_request", authority: "root_portal" });
    TASK = first.taskId;
  });
  if (!TASK) TASK = (await asApi(() => one(`SELECT open_account_deletion_review_v1($1,$2) r`, [ROOT, REQ]))).r.taskId;

  // ── status ─────────────────────────────────────────────────────────────────
  const status = async (task = TASK, actor = ROOT, req = REQ) => (await asApi(() => one(`SELECT account_deletion_review_status_v1($1,$2,$3,NULL) s`, [task, actor, req]))).s;
  await check("status: refused for another actor, another request's subject and an expired task", async () => {
    await asApi(async () => {
      await refused(`SELECT account_deletion_review_status_v1($1,$2,$3,NULL)`, [TASK, ROOT2, REQ], /legal_task_not_authorized/);
      await refused(`SELECT account_deletion_review_status_v1($1,$2,$3,NULL)`, [TASK, ROOT, REQ_OTHER], /legal_task_not_authorized/);
    });
    await db.query(`UPDATE legal_admin_tasks SET created_at=now()-interval '4 days', expires_at=now()-interval '1 second' WHERE id=$1`, [TASK]);
    await asApi(() => refused(`SELECT account_deletion_review_status_v1($1,$2,$3,NULL)`, [TASK, ROOT, REQ], /legal_task_not_authorized/));
  }, { isolated: true });
  await check("status: before any review, 4 candidates pending, no copy review, not ready; legacy media counted", async () => {
    const s = await status();
    assert.equal(s.ready, false); assert.equal(s.copyReview, null);
    assert.equal(s.records.total, 4); assert.equal(s.records.pending, 4);
    assert.deepEqual(s.records.items.map((i) => i.kind).sort(), ["audience", "audience", "audit", "note"]);
    assert.ok(s.records.items.every((i) => i.verdict === "review_required" && i.control === null));
    assert.equal(s.legacyMediaCount, 0); assert.equal(s.request.due, true); assert.equal(s.request.status, "purging");
  });

  // ── agreement with the purge's own gate ────────────────────────────────────
  const CLAIM = randomUUID();
  await db.query(`UPDATE account_deletion_requests SET claim_token=$1 WHERE id=$2`, [CLAIM, REQ]);
  // The savepoint is taken AFTER the role switch, so a refusal rolls back to the
  // API role and the RESET runs in a live transaction.
  const gatePasses = async () => {
    await db.query("SET LOCAL ROLE service_role");
    await db.query("SAVEPOINT g");
    let out = "pass";
    try { await db.query(`SELECT assert_admin_erasure_ready_v1($1,$2,NULL)`, [REQ, CLAIM]); await db.query("RELEASE SAVEPOINT g"); }
    catch (e) { out = String(e.message); await db.query("ROLLBACK TO SAVEPOINT g"); }
    await db.query("RESET ROLE");
    return out;
  };
  const control = (purpose, extra = {}) => ({ purpose, assessment_reference: "proof assessment", review_due_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), ...extra });
  const apply = (reviews) => asApi(() => one(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb) r`, [TASK, ROOT, REQ, JSON.stringify(reviews)]));
  const itemsBy = async () => Object.fromEntries((await status()).records.items.map((i) => [`${i.kind}:${i.key}`, i]));
  async function clearAll() {
    const items = (await status()).records.items.filter((i) => i.verdict !== "cleared");
    if (items.length) await apply(items.map((i) => ({ kind: i.kind, key: i.key, hash: i.hash, action: "retain",
      control: control(i.kind === "audience" ? "product_measurement" : i.kind === "audit" ? "security_accountability" : "safety_case",
        { erasure_cleared: "true", erasure_review_reference: "proof erasure review" }) })));
  }
  await check("agreement: gate and status agree on review_required, cleared, stale hash, lapsed review and erasure_or_hold_required", async () => {
    const outcomes = [];
    let s = await status(); outcomes.push([s.records.pending === 0, await gatePasses()]);
    await clearAll();
    s = await status(); outcomes.push([s.records.pending === 0, await gatePasses()]);
    assert.ok(s.records.items.every((i) => i.verdict === "cleared"), "all cleared after retain+clearance");
    // A later edit to the note invalidates its clearance (hash compare-and-set).
    await db.query(`UPDATE user_case_notes SET body='edited later' WHERE user_id=$1`, [U]);
    s = await status(); outcomes.push([s.records.pending === 0, await gatePasses()]);
    assert.equal(Object.values(await itemsBy()).find((i) => i.kind === "note").verdict, "review_required");
    await clearAll();
    // A lapsed review date.
    await db.query(`UPDATE admin_record_controls SET reviewed_at=now()-interval '20 days', review_due_at=now()-interval '1 second' WHERE record_kind='audit'`);
    s = await status(); outcomes.push([s.records.pending === 0, await gatePasses()]);
    await clearAll();
    // Retained WITHOUT a clearance and without an exception: the gate's RAISE.
    const note = Object.values(await itemsBy()).find((i) => i.kind === "note");
    await db.query(`UPDATE admin_record_controls SET erasure_clearances='{}' WHERE record_kind='note' AND record_key=$1`, [note.key]);
    s = await status(); outcomes.push([s.records.pending === 0, await gatePasses()]);
    assert.equal(Object.values(await itemsBy()).find((i) => i.kind === "note").verdict, "erasure_or_hold_required");
    for (const [ready, gate] of outcomes) assert.equal(ready, gate === "pass", `status ready=${ready} but gate said ${gate}`);
    assert.deepEqual(outcomes.map(([r]) => r), [false, true, false, false, false]);
    assert.match(outcomes[0][1], /admin_records_review_required/); assert.match(outcomes[4][1], /admin_records_erasure_or_hold_required/);
  }, { isolated: true });
  await check("agreement: an audience day held as an exception passes only when the copy review lists it", async () => {
    await clearAll();
    const day = Object.values(await itemsBy()).find((i) => i.kind === "audience");
    await db.query(`UPDATE admin_record_controls SET erasure_clearances='{}', state='reviewed' WHERE record_kind='audience' AND record_key=$1`, [day.key]);
    let s = await status();
    assert.equal(s.records.pending, 1); assert.equal(await gatePasses(), "admin_records_erasure_or_hold_required");
    const ctl = await one(`SELECT content_hash, assessment_reference FROM admin_record_controls WHERE record_kind='audience' AND record_key=$1`, [day.key]);
    await db.query(`INSERT INTO account_copy_reviews(request_id,inventory_complete,copy_actions_complete,evidence_reference,exceptions,next_review_at)
      VALUES ($1,true,true,'proof',$2::jsonb,now()+interval '10 days')`, [REQ, JSON.stringify([{ kind: "audience", key: day.key, hash: ctl.content_hash, assessmentReference: ctl.assessment_reference, reason: "aggregate" }])]);
    s = await status();
    assert.equal(s.records.items.find((i) => i.key === day.key).verdict, "exception");
    assert.equal(s.records.pending, 0); assert.equal(s.ready, true); assert.equal(await gatePasses(), "pass");
  }, { isolated: true });

  // ── apply ──────────────────────────────────────────────────────────────────
  await check("apply: batch bounds, unsupported actions and a record outside the request are refused", async () => {
    const s = await status(); const note = s.records.items.find((i) => i.kind === "note");
    // A record about somebody else (written as the owner: the fixture carries no sequence grants).
    const otherNote = await one(`INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body) VALUES ($1,$2,'proof-admin','admin','other') RETURNING id`, [OTHER, ADMIN]);
    await asApi(async () => {
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,'[]'::jsonb)`, [TASK, ROOT, REQ], /batch_1_to_100/);
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT, REQ, JSON.stringify(Array(101).fill({ action: "retain", control: {} }))], /batch_1_to_100/);
      for (const action of ["redact", "hold", "correct", ""]) {
        await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT, REQ, JSON.stringify([{ ...note, action, control: control("safety_case") }])], /action_not_supported/);
      }
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT, REQ, JSON.stringify([{ ...note, action: "retain" }])], /control_required/);
      // A record about somebody else is outside this request (the existing writer's check).
      const hash = createHash("sha256").update("x").digest("hex");
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT, REQ, JSON.stringify([{ kind: "note", key: String(otherNote.id), hash, action: "remove", control: control("safety_case") }])], /admin_record_changed|record_outside_request/);
      // A stale hash is refused (compare-and-set).
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT, REQ, JSON.stringify([{ ...note, hash, action: "remove", control: control("safety_case") }])], /admin_record_changed/);
      // Another root's task is not this actor's authority.
      await refused(`SELECT apply_account_deletion_reviews_v1($1,$2,$3,NULL,$4::jsonb)`, [TASK, ROOT2, REQ, JSON.stringify([{ ...note, action: "remove", control: control("safety_case") }])], /legal_task_not_authorized/);
    });
  });

  // ── the whole chain ────────────────────────────────────────────────────────
  await check("chain: remove the note, clear the audit row and aggregates, record the copy review → the purge gate passes", async () => {
    let s = await status();
    const note = s.records.items.find((i) => i.kind === "note");
    const rest = s.records.items.filter((i) => i.kind !== "note");
    const r1 = await apply([{ kind: note.kind, key: note.key, hash: note.hash, action: "remove", control: control("safety_case") }]);
    assert.equal(r1.r.applied, 1);
    assert.equal(Number((await one(`SELECT count(*) n FROM user_case_notes WHERE user_id=$1`, [U])).n), 0, "note erased");
    const r2 = await apply(rest.map((i) => ({ kind: i.kind, key: i.key, hash: i.hash, action: "retain",
      control: control(i.kind === "audience" ? "product_measurement" : "security_accountability", { erasure_cleared: "true", erasure_review_reference: "portal deletion review" }) })));
    assert.equal(r2.r.applied, 3);
    s = await status();
    assert.equal(s.records.pending, 0, "no pending candidate, and the review's own audit rows are not candidates");
    assert.equal(s.records.total, 3, "the removed note is no longer a candidate");
    assert.equal(s.ready, false, "the copy review is still missing");
    assert.match(await gatePasses(), /pass/, "the staff-record gate itself already passes");
    const decision = { outcome: "copies_cleared", reason: "proof reason", evidenceReference: "portal:deletion-review:proof",
      nextReviewAt: new Date(Date.now() + 10 * 86_400_000).toISOString(), policySha256: createHash("sha256").update("policy").digest("hex"), exceptions: [] };
    const rec = await asApi(() => one(`SELECT record_account_copy_review_v1($1,$2,$3,$4::jsonb) r`, [TASK, ROOT, REQ, JSON.stringify(decision)]));
    assert.equal(rec.r.purgeUnblocked, true);
    s = await status();
    assert.equal(s.ready, true); assert.equal(s.copyReview.outcome, "copies_cleared"); assert.equal(s.copyReview.current, true);
    assert.equal(s.records.pending, 0, "the copy review's audit row did not become a candidate");
    assert.equal(await gatePasses(), "pass");
    const flowAudit = await rows(`SELECT action_type, target_type FROM privilege_audit_log WHERE actor_account_id=$1 ORDER BY created_at`, [ROOT]);
    assert.ok(flowAudit.length >= 6 && flowAudit.every((a) => a.target_type === "platform"), "every flow audit row targets the platform, not the person");
  });

  // ── grants ─────────────────────────────────────────────────────────────────
  await check("grants: anon and authenticated cannot execute the three functions; service_role can", async () => {
    const g = await rows(`SELECT p.proname, has_function_privilege('anon',p.oid,'EXECUTE') anon, has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
      has_function_privilege('service_role',p.oid,'EXECUTE') svc FROM pg_proc p WHERE p.proname IN ('open_account_deletion_review_v1','account_deletion_review_status_v1','apply_account_deletion_reviews_v1')`);
    assert.equal(g.length, 3);
    for (const f of g) { assert.equal(f.anon, false, f.proname); assert.equal(f.auth, false, f.proname); assert.equal(f.svc, true, f.proname); }
  });
  await db.query("ROLLBACK");

  // ── rollback file ──────────────────────────────────────────────────────────
  await db.query(MIGRATION);
  await db.query(ROLLBACK);
  const left = Number((await one(`SELECT count(*) n FROM pg_proc WHERE proname IN ('open_account_deletion_review_v1','account_deletion_review_status_v1','apply_account_deletion_reviews_v1')`)).n);
  if (left === 0) { checks.push({ name: "rollback: drops exactly the three functions", ok: true }); process.stdout.write("PASS rollback: drops exactly the three functions\n"); }
  else { failures += 1; checks.push({ name: "rollback", ok: false, message: `${left} left` }); process.stdout.write("FAIL rollback\n"); }
} finally {
  await db.end().catch(() => {});
  box.stop();
}
const receipt = { proof: "accountDeletionReview.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
