/**
 * Media safety DB rehearsal 5a/5 — the least-privilege worker identity.
 *
 * Production fact first: the worker connects with the API's user, `postgres`,
 * which owns every public table and has BYPASSRLS -- so a SECURITY DEFINER
 * function restricts nothing for it. Then the plan: a login role that is a
 * member of rora_media_worker (the operator's cutover step, emulated here)
 *   * CAN claim jobs, apply decisions (including a full release), report
 *     failures, read the active policy and the legal documents, record its
 *     heartbeat, and use media_screening_results exactly as
 *     embed-worker/screening_store.py does;
 *   * CANNOT write moderation_subject_state / moderation_events /
 *     moderation_media_jobs / media_admissions directly, read messages,
 *     accounts, child-safety cases, storage or owned media, call the release
 *     or human-decision functions, or become service_role/postgres.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyWorkerRole.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { randomUUID } from "node:crypto";
import { openProof, assert, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("worker-role");
const { env } = proof;
const DB = await env.clone("ms_worker");
const c = await env.client(DB);
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const A = 9501, B = 9502, T = 885001, POLICY = randomUUID();
F.applyMigrations(env, DB, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
await F.seedPeople(c, [A, B]);
await F.seedMainThread(c, { threadId: T, userIds: [A, B] });
await F.seedBucket(c);
const obj = await F.seedObject(c, { ownerId: A, key: "main/messages/885001/9501/w.jpg" });
await c.query(`INSERT INTO moderation_policy_versions (id, version, policy_config, is_active, activated_at) VALUES ($1,'1.1.0','{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}',true,now())`, [POLICY]);
await c.query(`INSERT INTO legal_documents (id, kind, version, sha256, content_text) VALUES ('terms-ms','terms','1',$1,'t'), ('privacy-ms','privacy','1',$2,'p')`, [F.sha("t"), F.sha("p")]);
await c.query(`INSERT INTO legal_current_documents (singleton, terms_id, privacy_id) VALUES (true,'terms-ms','privacy-ms')`);
// Operator cutover, emulated: a login that is a member of the role.
await c.query(`CREATE ROLE ms_media_worker_login LOGIN IN ROLE rora_media_worker`);
const w = await env.client(DB, { user: "ms_media_worker_login", application: "media-worker" });

await proof.check("production fact: the worker's current identity (postgres) owns every public table and bypasses RLS", async () => {
  const r = await one(`SELECT r.rolbypassrls, r.rolsuper,
      (SELECT count(*)::int FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relkind IN ('r','p') AND t.relowner=r.oid) owned,
      (SELECT count(*)::int FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relkind IN ('r','p')) total
      FROM pg_roles r WHERE r.rolname='postgres'`);
  assert.equal(r.rolbypassrls, true); assert.equal(r.owned, r.total);
  // As owner it writes the moderation state directly -- the definer functions are not a boundary for it.
  await c.query("BEGIN");
  try { await c.query(`UPDATE moderation_subject_state SET updated_at=now()`); } finally { await c.query("ROLLBACK"); }
  return { ...r, note: "241 tables in the 2026-10-06 production dump, all owned by postgres (pooler user)" };
});

await proof.check("worker role attributes: NOLOGIN, NOINHERIT, NOBYPASSRLS, member of nothing, not service_role or postgres", async () => {
  const r = await one(`SELECT rolcanlogin, rolinherit, rolbypassrls, rolsuper, rolcreaterole,
      (SELECT count(*)::int FROM pg_auth_members m WHERE m.member=r.oid) member_of FROM pg_roles r WHERE rolname='rora_media_worker'`);
  assert.deepEqual(r, { rolcanlogin: false, rolinherit: false, rolbypassrls: false, rolsuper: false, rolcreaterole: false, member_of: 0 });
  await rejects(() => w.query(`SET ROLE service_role`), /permission denied/);
  await rejects(() => w.query(`SET ROLE postgres`), /permission denied/);
  return r;
});

await proof.check("cannot touch moderation state, events, jobs or the ledger directly", async () => {
  const out = {};
  for (const [label, sql] of [
    ["update moderation_subject_state", `UPDATE moderation_subject_state SET visibility_state='visible'`],
    ["insert moderation_events", `INSERT INTO moderation_events (subject_type,subject_id,event_type,actor_type) VALUES ('post','1','cleared','system')`],
    ["update moderation_media_jobs", `UPDATE moderation_media_jobs SET status='done'`],
    ["select media_admissions", `SELECT * FROM media_admissions`],
    ["update media_admissions", `UPDATE media_admissions SET state='released'`],
    ["insert release outbox", `INSERT INTO media_safety_release_outbox (admission_id,subject_type,subject_id) VALUES (gen_random_uuid(),'post','1')`],
  ]) { out[label] = (await rejects(() => w.query(sql), /permission denied/)).message; }
  return out;
});

await proof.check("cannot read unrelated data: messages, accounts, sessions, child-safety cases, owned media, storage", async () => {
  const out = {};
  for (const t of ["main_messages", "dm_messages", "rora", "privileged_sessions", "child_safety_cases", "owned_media_objects", "media_upload_stages", "storage.objects", "inbox_events"]) {
    out[t] = (await rejects(() => w.query(`SELECT 1 FROM ${t.includes(".") ? t : `public.${t}`} LIMIT 1`), /permission denied/)).message;
  }
  for (const fn of ["media_safety_release_v1(gen_random_uuid(), repeat('a',64), '{\"type\":\"system\"}')",
    "media_safety_human_decision_v1(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'clear', repeat('a',64))",
    "authorize_owned_media_v4(gen_random_uuid(), 1)"]) {
    await rejects(() => w.query(`SELECT public.${fn}`), /permission denied/);
  }
  return out;
});

await proof.check("CAN screen end to end through the functions: policy, claim, screening_results (screening_store.py SQL), apply -> released", async () => {
  const m = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: obj.url, type: "image" }] });
  const policy = (await w.query(`SELECT media_safety_active_policy_v1() p`)).rows[0].p;
  assert.equal(policy.id, POLICY);
  const job = (await w.query(`SELECT j FROM media_safety_claim_jobs_v1('media-worker:least', 4) j`)).rows[0].j;
  assert.equal(job.subjectId, String(m.id));
  const key = [job.objects[0].sha256, "suitability.image", "google.vision", "safesearch-v1", "r2048-jpeg-v1", A];
  const KEY = "sha256=$1 AND capability=$2 AND provider=$3 AND model=$4 AND rendition_version=$5 AND owner_user_id=$6";
  // reserve, set_operation, complete, get -- the PgScreeningStore statements.
  await w.query(`INSERT INTO public.media_screening_results (sha256, capability, provider, model, rendition_version, owner_user_id,
      status, operation_name, signals, coverage, submitted_at, completed_at, error)
    VALUES ($1,$2,$3,$4,$5,$6,'pending',NULL,NULL,NULL,now(),NULL,'{"submissions":0}'::jsonb)
    ON CONFLICT (sha256, capability, provider, model, rendition_version, owner_user_id) DO UPDATE SET status='pending'
    WHERE media_screening_results.status='failed' RETURNING status`, key);
  await w.query(`UPDATE public.media_screening_results SET operation_name=$7, submitted_at=now(),
      error=coalesce(error,'{}'::jsonb) || jsonb_build_object('submissions', 1) WHERE ${KEY} AND status='pending'`, [...key, "projects/p/operations/1"]);
  await w.query(`INSERT INTO public.media_screening_results (sha256, capability, provider, model, rendition_version, owner_user_id,
      status, operation_name, signals, coverage, submitted_at, completed_at, error)
    VALUES ($1,$2,$3,$4,$5,$6,'completed',NULL,$7::jsonb,$8::jsonb,now(),now(),'{}'::jsonb)
    ON CONFLICT (sha256, capability, provider, model, rendition_version, owner_user_id) DO UPDATE
      SET status='completed', signals=EXCLUDED.signals, coverage=EXCLUDED.coverage, completed_at=now()`, [...key, { adult: "VERY_UNLIKELY" }, { complete: true }]);
  const stored = (await w.query(`SELECT status, operation_name FROM public.media_screening_results WHERE ${KEY}`, key)).rows[0];
  assert.equal(stored.status, "completed");
  // Signals on an incomplete row are refused by the table itself.
  await rejects(() => w.query(`UPDATE public.media_screening_results SET status='failed' WHERE ${KEY}`, key), /signals_complete/);
  const adm = { subject_type: job.subjectType, subject_id: job.subjectId, revision: job.revision, objects: job.objects, required_capabilities: job.requiredCapabilities };
  const res = { schema: "rora.media-safety.v1", subject: { type: adm.subject_type, id: adm.subject_id, revision: adm.revision },
    objects: adm.objects, policy: { versionId: POLICY, mappingVersion: "sfw-2026-10-06.1" },
    capabilities: { "suitability.image": { status: "completed", outcome: "pass" } }, suitability: { verdict: "pass", reasonCodes: [] },
    decision: { action: "release", complete: true } };
  const r = (await w.query(`SELECT media_safety_apply_automated_decision_v1($1,'media-worker:least',$2,$3,$4,$5,$6) r`,
    [job.jobId, job.attempt, job.admissionId, job.revision, POLICY, res])).rows[0].r;
  assert.equal(r.outcome, "released");
  assert.ok((await one(`SELECT visible_at FROM main_messages WHERE id=$1`, [m.id])).visible_at);
  return { released: r.outcome, screening: stored };
});

await proof.check("CAN report a service failure, read the legal documents in force and record a heartbeat (incl. worker.embed) -- only through functions", async () => {
  const m = await F.insertOldApiMainMessage(c, { threadId: T, senderId: A, attachments: [{ url: obj.url, type: "image" }] });
  const job = (await w.query(`SELECT j FROM media_safety_claim_jobs_v1('media-worker:least', 4) j`)).rows[0].j;
  assert.equal(job.subjectId, String(m.id));
  const f = (await w.query(`SELECT media_safety_fail_job_v1($1,'media-worker:least',$2,'provider_timeout') r`, [job.jobId, job.attempt])).rows[0].r;
  assert.equal(f.outcome, "retry_scheduled");
  const docs = (await w.query(`SELECT kind FROM media_safety_worker_legal_documents_v1() ORDER BY kind`)).rows.map((r) => r.kind);
  assert.deepEqual(docs, ["privacy", "terms"]);
  await rejects(() => w.query(`SELECT 1 FROM legal_documents`), /permission denied/);
  const hb = (await w.query(`SELECT media_safety_record_worker_run_v1('media-worker','run-1',now(),'succeeded',12,1,'{}') r`)).rows[0].r;
  assert.equal(hb, true);
  // The existing heartbeat key the control plane reads.
  const embed = (await w.query(`SELECT media_safety_record_worker_run_v1('worker.embed','worker-1:1700000000000',now(),'succeeded',40,3,'{"claimed":3}') r`)).rows[0].r;
  assert.equal(embed, true);
  assert.equal((await one(`SELECT outcome FROM platform_process_runs WHERE process_key='worker.embed' AND run_id='worker-1:1700000000000'`)).outcome, "succeeded");
  await rejects(() => w.query(`SELECT media_safety_record_worker_run_v1('worker.embedx','r',now(),'succeeded',1,1,'{}')`), /worker_run_invalid/);
  await rejects(() => w.query(`SELECT media_safety_record_worker_run_v1('account-purge','run-1',now(),'succeeded',12,1,'{}')`), /worker_run_invalid/);
  await rejects(() => w.query(`INSERT INTO platform_process_runs (process_key, run_id) VALUES ('media-worker','x')`), /permission denied/);
  return { fail: f.outcome, legal: docs, heartbeat: hb, workerEmbedHeartbeat: embed };
});

await w.end();
await c.query(`DROP ROLE ms_media_worker_login`);
await c.end();
await proof.finish();
