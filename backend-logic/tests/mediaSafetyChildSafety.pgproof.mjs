/**
 * Media safety DB rehearsal 5b/5 — child-safety records (13) and the
 * QuickTime allowlist (12).
 *
 *   * 13 refuses to build the one-open-case index over existing duplicates
 *     (and changes nothing); after a person resolves them it applies; the index
 *     then refuses a second open case and open_child_safety_case_v1 still
 *     returns the existing one; the new columns are nullable and not backfilled;
 *   * the reporting outbox: admin/root only; a person's review only (no
 *     classifier fields); deduplicated by (case, object); anything meaning
 *     "sent" refused while the active policy keeps reporting disabled (launch);
 *     transitions are a closed set; service_role reads, never writes; no
 *     trigger anywhere writes the outbox (no automatic path);
 *   * 12 refuses to run before database-enforced admission (04) exists, then
 *     adds video/quicktime once; its rollback removes only that value.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyChildSafety.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { randomUUID } from "node:crypto";
import { openProof, assert, asApiRole, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("child-safety");
const { env } = proof;
const DB = await env.clone("ms_child_safety");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const ref = () => `RORA-${randomUUID()}`;
const accounts = {};
const sessions = {};
for (const tier of ["mod", "admin"]) {
  accounts[tier] = (await one(`INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier) VALUES ($1,'x','x',$2) RETURNING id`, [`cs-${tier}`, tier])).id;
  sessions[tier] = (await one(`INSERT INTO privileged_sessions (account_id, session_token_hash, tier_at_creation, expires_at) VALUES ($1,$2,$3, now()+interval '1 hour') RETURNING id`, [accounts[tier], F.sha(`cs-${tier}`), tier])).id;
}
const POLICY = randomUUID();
await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at) VALUES ($1,'1.1.0','{"mediaSafety":{"reporting":{"enabled":false}}}',true,now())`, [POLICY]);

await proof.check("QuickTime allowlist refuses to run before database-enforced admission (04)", async () => {
  await F.seedBucket(c);
  F.applyMigrations(env, DB, ["01_media_admissions", "02_delivery_order", "03_delivery_order_backfill"]);
  const r = env.psqlTry(DB, F.sqlFile("12_storage_quicktime"));
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /apply MEDIA_SAFETY_2026-10-06_04_admission_holds.sql first/);
  assert.ok(!(await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types.includes("video/quicktime"));
  return { refused: true };
});

await proof.check("before 13: production's CHECK refuses a case on a slot surface (board_cover)", async () => {
  await rejects(() => c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id) VALUES ($1,'board_cover',$2)`, [ref(), randomUUID()]), /child_safety_cases_subject_type_check/);
  return { refused: "board_cover" };
});

let dupSubject;
await proof.check("13 refuses over duplicate open cases and changes nothing; applies once a person resolves them", async () => {
  F.applyMigrations(env, DB, ["04_admission_holds", "05_unread_visibility", "06_release_outbox", "07_release", "08_automated_decision",
    "09_human_decisions", "10_operation_cancellation", "11_screening_results", "12_storage_quicktime"]);
  dupSubject = String(Date.now());
  const r1 = ref(), r2 = ref();
  await c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id) VALUES ($1,'post',$3),($2,'post',$3)`, [r1, r2, dupSubject]);
  const r = env.psqlTry(DB, F.sqlFile("13_child_safety"));
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /child_safety_cases_duplicate_open: 1 subject/);
  assert.equal(Number((await one(`SELECT count(*) n FROM information_schema.columns WHERE table_name='child_safety_cases' AND column_name='origin'`)).n), 0, "nothing changed");
  await c.query(`UPDATE child_safety_cases SET state='closed_no_escalation', resolved_at=now(), resolution='merged into ${r1}' WHERE case_reference=$1`, [r2]);
  env.psql(DB, F.sqlFile("13_child_safety"));
  env.psql(DB, F.sqlFile("14_media_worker_role"));
  const cols = await one(`SELECT origin, resolved_by, acknowledged_by FROM child_safety_cases WHERE case_reference=$1`, [r1]);
  assert.deepEqual(cols, { origin: null, resolved_by: null, acknowledged_by: null }, "no backfill");
  return { refusedFirst: true, then: "applied" };
});

await proof.check("one open case per subject: a second open case is refused; open_child_safety_case_v1 returns the existing one", async () => {
  await rejects(() => c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id) VALUES ($1,'post',$2)`, [ref(), dupSubject]), /child_safety_cases_one_open_per_subject/);
  const existing = (await one(`SELECT case_reference FROM child_safety_cases WHERE subject_id=$1 AND state='open'`, [dupSubject])).case_reference;
  const opened = (await one(`SELECT open_child_safety_case_v1($1,'post',$2,'assessment-ref') r`, [accounts.admin, dupSubject])).r;
  assert.equal(opened, existing);
  await rejects(() => c.query(`UPDATE child_safety_cases SET origin='classifier' WHERE case_reference=$1`, [existing]), /child_safety_cases_origin_check/);
  return { existing };
});

await proof.check("13 widens the case subject types (additive): a case can open on every slot surface", async () => {
  const out = {};
  for (const type of ["board_cover", "verse_visual", "verse_resource", "main_group_avatar", "user_profile", "verse_profile", "post"]) {
    out[type] = (await one(`SELECT open_child_safety_case_v1($1,$2,$3,'specialist-match-ref') r`, [accounts.admin, type, `slot-${type}`])).r;
    assert.match(out[type], /^RORA-/);
  }
  await rejects(() => c.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id) VALUES ($1,'not_a_surface','x')`, [ref()]), /child_safety_cases_subject_type_check/);
  const def = (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname='child_safety_cases_subject_type_check'`)).d;
  return { opened: Object.keys(out), constraint: def };
});

let caseRef; let sub;
const review = (actor, extra = {}) => ({ decision: "report", basis: "human_review", reviewedAt: new Date(Date.now() - 1000).toISOString(), actorId: actor, ...extra });
await proof.check("reporting outbox: admin/root only, a person's review only, deduplicated by (case, object)", async () => {
  caseRef = (await one(`SELECT case_reference FROM child_safety_cases WHERE subject_id=$1 AND state='open'`, [dupSubject])).case_reference;
  const object = randomUUID();
  const key = `${caseRef}:${object}`;
  await rejects(() => c.query(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.mod, review(accounts.mod), key, sessions.mod]), /safety_operator_required/);
  await rejects(() => c.query(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin, { basis: "classifier" }), key, sessions.admin]), /review_invalid/);
  await rejects(() => c.query(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin), `${caseRef}:other`, sessions.admin]), /review_invalid/);
  // A live session of that account is required (as for media_safety_human_decision_v1).
  for (const session of [null, randomUUID(), sessions.mod]) {
    await rejects(() => c.query(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin), key, session]), /safety_operator_session_required/);
  }
  await c.query(`UPDATE privileged_sessions SET expires_at = now() - interval '1 minute' WHERE id=$1`, [sessions.admin]);
  await rejects(() => c.query(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin), key, sessions.admin]), /safety_operator_session_required/);
  await c.query(`UPDATE privileged_sessions SET expires_at = now() + interval '1 hour' WHERE id=$1`, [sessions.admin]);
  sub = await one(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin, { score: 0.99 }), key, sessions.admin]);
  assert.equal(sub.state, null, "prepared = nothing sent");
  assert.equal(sub.review.score, undefined, "classifier fields are not carried");
  const again = await one(`SELECT * FROM prepare_child_safety_report_submission_v1($1,$2,$3,$6,$4,$5)`, [caseRef, object, accounts.admin, review(accounts.admin), key, sessions.admin]);
  assert.equal(again.id, sub.id, "deduplicated");
  return { submission: sub.id };
});

await proof.check("nothing can be marked sent while the active policy keeps reporting disabled; transitions are a closed set", async () => {
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'submitted',$2,$3,'ext-1','{}')`, [sub.id, accounts.admin, sessions.admin]), /reporting_disabled/);
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'unknown',$2,$3,NULL,'{}')`, [sub.id, accounts.admin, sessions.admin]), /reporting_disabled/);
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'submitted',$2,$3,'ext-1','{}')`, [sub.id, accounts.admin, sessions.mod]), /safety_operator_session_required/);
  await c.query(`UPDATE privileged_sessions SET invalidated_at = now() WHERE id=$1`, [sessions.admin]);
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'submitted',$2,$3,'ext-1','{}')`, [sub.id, accounts.admin, sessions.admin]), /safety_operator_session_required/);
  await c.query(`UPDATE privileged_sessions SET invalidated_at = NULL WHERE id=$1`, [sessions.admin]);
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'finished',$2,$3,NULL,'{}')`, [sub.id, accounts.admin, sessions.admin]), /submission_state_conflict/);
  // Rehearsal only: a policy that enables reporting (not the launch policy).
  await c.query(`UPDATE moderation_policy_versions SET policy_config='{"mediaSafety":{"reporting":{"enabled":true}}}' WHERE id=$1`, [POLICY]);
  const unknown = await one(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'unknown',$2,$3,NULL,'{"error":"timeout"}')`, [sub.id, accounts.admin, sessions.admin]);
  assert.equal(unknown.state, "unknown");
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY[NULL]::text[],'submitted',$2,$3,'x','{}')`, [sub.id, accounts.admin, sessions.admin]), /submission_state_conflict/);
  const submitted = await one(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY['unknown'],'submitted',$2,$3,'ext-1','{}')`, [sub.id, accounts.admin, sessions.admin]);
  assert.equal(submitted.external_reference, "ext-1");
  const finished = await one(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY['submitted'],'finished',$2,$3,NULL,'{}')`, [sub.id, accounts.admin, sessions.admin]);
  assert.equal(finished.state, "finished");
  await rejects(() => c.query(`SELECT * FROM transition_child_safety_report_submission_v1($1,ARRAY['finished'],'retracted',$2,$3,NULL,'{}')`, [sub.id, accounts.admin, sessions.admin]), /submission_state_conflict/);
  await c.query(`UPDATE moderation_policy_versions SET policy_config='{"mediaSafety":{"reporting":{"enabled":false}}}' WHERE id=$1`, [POLICY]);
  return { disabled: "refused", enabledPath: ["unknown", "submitted", "finished"] };
});

await proof.check("access: service_role reads only; API roles nothing; no trigger or other function writes the outbox", async () => {
  const svc = await asApiRole(env, DB, "service_role");
  try {
    assert.equal((await svc.query(`SELECT count(*)::int n FROM child_safety_report_submissions`)).rows[0].n, 1);
    await rejects(() => svc.query(`INSERT INTO child_safety_report_submissions (case_reference, object_id, idempotency_key, review, prepared_by) VALUES ('x',gen_random_uuid(),'k','{}',gen_random_uuid())`), /permission denied/);
    await rejects(() => svc.query(`UPDATE child_safety_report_submissions SET state='submitted' WHERE true`), /permission denied/);
  } finally { await svc.end(); }
  for (const role of ["anon", "authenticated"]) {
    const api = await asApiRole(env, DB, role);
    try { await rejects(() => api.query(`SELECT 1 FROM child_safety_report_submissions`), /permission denied/); } finally { await api.end(); }
  }
  const writers = (await c.query(`SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND p.prokind='f' AND pg_get_functiondef(p.oid) ILIKE '%insert into public.child_safety_report_submissions%' ORDER BY 1`)).rows.map((r) => r.proname);
  assert.deepEqual(writers, ["prepare_child_safety_report_submission_v1"]);
  const triggers = Number((await one(`SELECT count(*) n FROM pg_trigger WHERE tgrelid='public.child_safety_report_submissions'::regclass AND NOT tgisinternal`)).n);
  assert.equal(triggers, 0);
  return { writers, triggers };
});

await proof.check("QuickTime added once behind admission; rollback removes only that value", async () => {
  const before = (await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types;
  assert.equal(before.filter((m) => m === "video/quicktime").length, 1);
  env.psql(DB, F.sqlFile("12_storage_quicktime"));
  assert.deepEqual((await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types, before);
  env.psql(DB, F.sqlFile("12_storage_quicktime", { rollback: true }));
  const after = (await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types;
  assert.deepEqual(after, before.filter((m) => m !== "video/quicktime"));
  return { before, after };
});

await proof.check("rollback of 13 refuses to narrow the subject types while a case exists on a slot surface (nothing changes)", async () => {
  const r = env.psqlTry(DB, F.sqlFile("13_child_safety", { rollback: true }));
  assert.equal(r.ok, false);
  assert.match(r.errors.join(" "), /child_safety_cases_on_slot_surfaces/);
  const def = (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname='child_safety_cases_subject_type_check'`)).d;
  assert.ok(def.includes("main_group_avatar"), "still the widened CHECK");
  assert.equal(Number((await one(`SELECT count(*) n FROM information_schema.tables WHERE table_name='child_safety_report_submissions'`)).n), 1);
  return { refused: true };
});

await c.end();
await proof.finish();
