/**
 * Media safety DB rehearsal 1/5 — the DEPLOY rehearsal of the fifteen
 * migrations on production's schema (schema-only dump, restored into the
 * Supabase image production runs; tests/helpers/mediaSafetySchema.mjs).
 *
 *   1. baseline: a clone at production's state, with a few legacy messages;
 *   2. apply each migration in order, TWICE: the second run changes nothing
 *      (catalog fingerprint equal), and its own catalog checks hold
 *      (columns, constraints, indexes, triggers, grants, RLS, search_path);
 *   3. D-066: every new table read through the backend's runtime identities --
 *      service_role the way PostgREST reaches it (authenticator + SET ROLE) and
 *      the table owner the pooler connects as (postgres) -- and refused to anon
 *      and authenticated;
 *   4. roll back in reverse order: the catalog returns to the baseline exactly
 *      (every function md5 and ACL, trigger, column, constraint, index,
 *      policy, table ACL/RLS, the worker role, the bucket allowlist);
 *   5. re-apply: equal to the first apply.
 *
 *   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema-public-storage.sql node tests/mediaSafetyMigrations.pgproof.mjs [--out=/abs/receipt.json] [--keep]
 */
import { openProof, assert, asApiRole, rejects } from "./helpers/mediaSafetySchemaProof.mjs";
import { catalogFingerprint } from "./helpers/mediaSafetySchema.mjs";
import * as F from "./helpers/mediaSafetySchemaFixtures.mjs";

const proof = await openProof("migrations");
const { env } = proof;
const DB = await env.clone("ms_deploy");
const c = await env.client(DB);

const TABLES = ["main_messages", "dm_messages", "verse_chat_messages", "moderation_media_jobs", "moderation_subject_state", "inbox_events",
  "channel_hub_message_attachments", "child_safety_cases", "main_message_notification_jobs", "client_operation_receipts",
  "media_admissions", "media_safety_release_outbox", "client_operation_tombstones", "media_screening_results", "child_safety_report_submissions",
  "media_upload_stages"];
const FUNCTIONS = ["message_commit_order_v1", "enqueue_main_message_notification_v1", "claim_main_message_notifications_v1",
  "get_channel_hub_attachment_access_target", "main_thread_unread_counts_v1", "main_unread_message_count_v1", "mark_main_thread_read",
  "mark_dm_thread_read", "inbox_conversation_snapshot_v2", "mutate_inbox_presentation_v2", "decide_reviewed_post_v1",
  "record_client_operation_v1", "cancel_client_operation_v1", "client_operation_guard_v1", "dm_thread_unread_counts_v1",
  "prepare_child_safety_report_submission_v1", "transition_child_safety_report_submission_v1", "media_screening_results_touch_v1",
  "claim_expired_media_uploads_v1", "child_safety_operator_session_v1"];
async function fingerprint() {
  const fp = await catalogFingerprint(c, { tables: TABLES, functions: FUNCTIONS, functionPrefixes: ["media_safety_"] });
  fp.bucket = (await c.query("SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'")).rows[0]?.allowed_mime_types ?? null;
  return fp;
}
const one = async (sql, params = []) => (await c.query(sql, params)).rows[0];
const has = async (sql, params = []) => Object.values(await one(sql, params))[0];

let baseline; let applied;
await proof.check("baseline: clone at production's state, legacy rows present", async () => {
  await F.seedBucket(c);
  await F.seedPeople(c, [9101, 9102]);
  await F.seedMainThread(c, { threadId: 881001, userIds: [9101, 9102] });
  await F.insertOldApiMainMessage(c, { threadId: 881001, senderId: 9101, body: "legacy one" });
  await F.insertOldApiMainMessage(c, { threadId: 881001, senderId: 9102, body: "legacy two" });
  baseline = await fingerprint();
  assert.ok(Object.keys(baseline.functions).some((k) => k.startsWith("message_commit_order_v1")));
  assert.equal(Object.keys(baseline.functions).filter((k) => k.startsWith("media_safety_")).length, 0, "no media_safety_ objects before");
  return { functions: Object.keys(baseline.functions).length, triggers: baseline.triggers.length, bucket: baseline.bucket };
});

const perMigration = {
  "01_media_admissions": async () => {
    assert.equal(await has(`SELECT relrowsecurity FROM pg_class WHERE oid='public.media_admissions'::regclass`), true);
    const cons = (await c.query(`SELECT conname FROM pg_constraint WHERE conrelid='public.media_admissions'::regclass ORDER BY 1`)).rows.map((r) => r.conname);
    for (const name of ["media_admissions_subject_revision_key", "media_admissions_released_has_time", "media_admissions_capabilities_known", "media_admissions_state_check"]) assert.ok(cons.includes(name), name);
    // NULL-safety of the capability CHECK: an empty array is allowed, an unknown value is not.
    await c.query("BEGIN");
    try {
      await c.query(`SET LOCAL rora.media_safety_writer='hold'`);
      await c.query(`INSERT INTO media_admissions(subject_type,subject_id,revision,state,required_capabilities) VALUES('post','x',repeat('a',64),'awaiting_review','{}')`);
      await rejects(() => c.query(`INSERT INTO media_admissions(subject_type,subject_id,revision,required_capabilities) VALUES('post','y',repeat('b',64),'{made.up}')`), /capabilities_known/);
    } finally { await c.query("ROLLBACK"); }
    return { constraints: cons };
  },
  "02_delivery_order": async () => {
    for (const t of ["main_messages", "dm_messages", "verse_chat_messages"]) {
      assert.equal(await has(`SELECT count(*)::int FROM information_schema.columns WHERE table_name=$1 AND column_name='visible_at' AND is_nullable='YES' AND column_default IS NULL`, [t]), 1, `${t}.visible_at`);
    }
    const idx = (await c.query(`SELECT indexname FROM pg_indexes WHERE indexname IN ('main_messages_thread_visible_idx','dm_messages_thread_visible_idx','verse_chat_messages_channel_visible_idx')`)).rows.length;
    assert.equal(idx, 3);
    assert.equal(await has(`SELECT count(*)::int FROM pg_trigger WHERE tgname='a_thread_commit_order' AND tgrelid='public.verse_chat_messages'::regclass`), 1);
    const legacy = await one(`SELECT count(*) FILTER (WHERE visible_at IS NULL)::int nulls, count(*)::int total FROM main_messages WHERE thread_id=881001`);
    assert.deepEqual(legacy, { nulls: 2, total: 2 }, "02 rewrites no existing row");
    return { legacy };
  },
  "03_delivery_order_backfill": async () => {
    const legacy = await one(`SELECT count(*) FILTER (WHERE visible_at = created_at)::int filled, count(*)::int total FROM main_messages WHERE thread_id=881001`);
    assert.deepEqual(legacy, { filled: 2, total: 2 });
    const enabled = (await c.query(`SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid IN ('public.main_messages'::regclass,'public.dm_messages'::regclass,'public.verse_chat_messages'::regclass) AND NOT tgisinternal AND tgenabled <> 'O'`)).rows;
    assert.deepEqual(enabled, [], "every trigger re-enabled");
    return { legacy };
  },
  "04_admission_holds": async () => {
    const triggers = (await c.query(`SELECT tgrelid::regclass::text t, tgname FROM pg_trigger WHERE NOT tgisinternal AND (tgname LIKE 'a_media_admission%' OR tgname LIKE 'media_safety_%') ORDER BY 1,2`)).rows.map((r) => `${r.t}.${r.tgname}`);
    for (const t of ["main_messages.a_media_admission", "main_messages.a_media_admission_record", "dm_messages.a_media_admission", "dm_messages.a_media_admission_record",
      "verse_chat_messages.a_media_admission", "verse_chat_messages.a_media_admission_record", "channel_hub_message_attachments.a_media_admission_attachment",
      "media_admissions.media_safety_admission_job", "media_admissions.media_safety_write_guard", "media_admissions.media_safety_admission_supersede",
      "moderation_subject_state.media_safety_release_guard", "inbox_events.media_safety_held_target"]) assert.ok(triggers.includes(t), t);
    // Trigger order on dm_messages: the admission trigger before commit order.
    const order = (await c.query(`SELECT tgname FROM pg_trigger WHERE tgrelid='public.dm_messages'::regclass AND NOT tgisinternal AND tgtype & 2 = 2 AND tgtype & 4 = 4 ORDER BY tgname`)).rows.map((r) => r.tgname);
    assert.ok(order.indexOf("a_media_admission") < order.indexOf("a_thread_commit_order"));
    for (const t of ["dm_messages", "verse_chat_messages"]) assert.equal(await has(`SELECT count(*)::int FROM information_schema.columns WHERE table_name=$1 AND column_name='media_admission'`, [t]), 1);
    assert.equal(await has(`SELECT count(*)::int FROM information_schema.columns WHERE table_name='moderation_media_jobs' AND column_name='admission_id'`), 1);
    const grants = await one(`SELECT has_table_privilege('service_role','public.media_admissions','INSERT') ins,
      has_table_privilege('service_role','public.media_admissions','UPDATE') upd, has_table_privilege('service_role','public.media_admissions','DELETE') del,
      has_table_privilege('authenticated','public.media_admissions','INSERT') auth_ins`);
    assert.deepEqual(grants, { ins: true, upd: false, del: false, auth_ins: false }, "service_role inserts slot admissions; never updates or deletes");
    return { triggers, grants };
  },
  "05_unread_visibility": async () => {
    assert.equal(await has(`SELECT has_function_privilege('service_role','public.dm_thread_unread_counts_v1(bigint,uuid[])','EXECUTE')`), true);
    assert.equal(await has(`SELECT has_function_privilege('anon','public.dm_thread_unread_counts_v1(bigint,uuid[])','EXECUTE')`), false);
  },
  "06_release_outbox": async () => {
    assert.equal(await has(`SELECT count(*)::int FROM pg_constraint WHERE conname='media_safety_release_outbox_admission_key'`), 1);
  },
  "07_release": async () => {
    assert.equal(await has(`SELECT has_function_privilege('service_role','public.media_safety_release_v1(uuid,text,jsonb)','EXECUTE')`), true);
    assert.equal(await has(`SELECT has_function_privilege('authenticated','public.media_safety_release_v1(uuid,text,jsonb)','EXECUTE')`), false);
  },
  "08_automated_decision": async () => {
    assert.equal(await has(`SELECT has_function_privilege('service_role','public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)','EXECUTE')`), true);
  },
  "09_human_decisions": async () => {
    assert.equal(await has(`SELECT has_function_privilege('service_role','public.media_safety_human_decision_v1(uuid,uuid,uuid,text,text,text[],boolean,text,text)','EXECUTE')`), true);
    assert.equal(await has(`SELECT has_function_privilege('anon','public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid)','EXECUTE')`), false);
  },
  "10_operation_cancellation": async () => {
    const first = (await c.query(`SELECT tgname FROM pg_trigger WHERE tgrelid='public.main_messages'::regclass AND NOT tgisinternal AND tgtype & 2 = 2 AND tgtype & 4 = 4 ORDER BY tgname LIMIT 1`)).rows[0].tgname;
    assert.equal(first, "a_client_operation_guard", "the cancellation guard is the first BEFORE INSERT trigger");
  },
  "11_screening_results": async () => {
    const cons = (await c.query(`SELECT conname FROM pg_constraint WHERE conrelid='public.media_screening_results'::regclass`)).rows.map((r) => r.conname);
    assert.ok(cons.includes("media_screening_results_signals_complete"));
  },
  "12_storage_quicktime": async () => {
    const list = (await one(`SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'`)).allowed_mime_types;
    assert.equal(list.filter((m) => m === "video/quicktime").length, 1, "added once, idempotently");
    return { allowed: list };
  },
  "13_child_safety": async () => {
    assert.equal(await has(`SELECT count(*)::int FROM pg_indexes WHERE indexname='child_safety_cases_one_open_per_subject' AND indexdef LIKE '%UNIQUE%'`), 1);
    for (const col of ["origin", "resolved_by", "acknowledged_by"]) assert.equal(await has(`SELECT count(*)::int FROM information_schema.columns WHERE table_name='child_safety_cases' AND column_name=$1 AND is_nullable='YES'`, [col]), 1, col);
    const def = await has(`SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname='child_safety_cases_subject_type_check'`);
    for (const t of ["post", "verse_profile", "board_cover", "verse_visual", "verse_resource", "main_group_avatar"]) assert.ok(def.includes(`'${t}'`), t);
  },
  "15_stage_lifetime": async () => {
    const def = (await one(`SELECT pg_get_functiondef('public.claim_expired_media_uploads_v1(integer)'::regprocedure) d`)).d;
    assert.ok(def.includes("media_admissions"), "open admissions keep their stages");
    assert.equal(await has(`SELECT has_function_privilege('service_role','public.claim_expired_media_uploads_v1(integer)','EXECUTE')`), true, "grant kept");
    assert.equal(await has(`SELECT has_function_privilege('anon','public.claim_expired_media_uploads_v1(integer)','EXECUTE')`), false);
  },
  "14_media_worker_role": async () => {
    const r = await one(`SELECT rolcanlogin, rolbypassrls, rolsuper, rolinherit FROM pg_roles WHERE rolname='rora_media_worker'`);
    assert.deepEqual(r, { rolcanlogin: false, rolbypassrls: false, rolsuper: false, rolinherit: false });
    return { role: r };
  },
};

await proof.check("apply in order, each twice; per-migration catalog checks", async () => {
  const out = {};
  for (const name of F.MIGRATIONS) {
    env.psql(DB, F.sqlFile(name));
    const first = await fingerprint();
    env.psql(DB, F.sqlFile(name));
    assert.deepEqual(await fingerprint(), first, `${name}: re-applying is a no-op`);
    out[name] = (await perMigration[name]()) ?? "ok";
  }
  applied = await fingerprint();
  return out;
});

await proof.check("every new SECURITY DEFINER function pins search_path and is not executable by PUBLIC/anon/authenticated", async () => {
  const rows = (await c.query(`SELECT p.oid::regprocedure::text sig, p.prosecdef, p.proconfig,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public' AND (p.proname LIKE 'media_safety_%' OR p.proname = ANY($1))`, [FUNCTIONS])).rows;
  const bad = rows.filter((r) => (r.prosecdef && !(r.proconfig || []).some((x) => x.startsWith("search_path="))
    && !["mark_main_thread_read(bigint,bigint)", "mark_dm_thread_read(uuid,bigint)"].includes(r.sig)) || r.anon || r.auth);
  assert.deepEqual(bad, [], "pinned search_path, no API-role execute");
  return { functions: rows.length, note: "mark_main_thread_read / mark_dm_thread_read keep production's (absent) search_path; their bodies are schema-qualified" };
});

await proof.check("D-066: new tables read through the runtime identities; API roles refused", async () => {
  const tables = ["media_admissions", "media_safety_release_outbox", "client_operation_tombstones", "media_screening_results", "child_safety_report_submissions"];
  const evidence = {};
  const service = await asApiRole(env, DB, "service_role");
  const owner = await env.client(DB, { user: "postgres", application: "backend-pooler-identity" });
  try {
    for (const t of tables) {
      const s = (await service.query(`SELECT count(*)::int n FROM public.${t}`)).rows[0].n;
      const o = (await owner.query(`SELECT count(*)::int n FROM public.${t}`)).rows[0].n;
      evidence[t] = { service_role: `read ok (${s} rows)`, owner_postgres: `read ok (${o} rows)` };
    }
    for (const role of ["anon", "authenticated"]) {
      const api = await asApiRole(env, DB, role);
      try {
        for (const t of tables) {
          await rejects(() => api.query(`SELECT 1 FROM public.${t} LIMIT 1`), /permission denied/);
          evidence[t][role] = "permission denied";
        }
        await rejects(() => api.query(`SELECT public.media_safety_release_v1(gen_random_uuid(), repeat('a',64), '{"type":"system"}')`), /permission denied/);
      } finally { await api.end(); }
    }
    // service_role can write only through functions (no INSERT on the ledger's companions).
    await rejects(() => service.query(`INSERT INTO public.media_safety_release_outbox(admission_id,subject_type,subject_id) VALUES (gen_random_uuid(),'post','1')`), /permission denied/);
    await rejects(() => service.query(`INSERT INTO public.client_operation_tombstones(user_id,kind,operation_id) VALUES (1,'main_message',gen_random_uuid())`), /permission denied/);
    evidence.ownerIdentity = (await owner.query(`SELECT current_user, rolbypassrls, rolsuper FROM pg_roles WHERE rolname=current_user`)).rows[0];
  } finally { await service.end(); await owner.end(); }
  return evidence;
});

await proof.check("rollback in reverse order returns the catalog to the baseline exactly", async () => {
  for (const name of [...F.MIGRATIONS].reverse()) env.psql(DB, F.sqlFile(name, { rollback: true }));
  const after = await fingerprint();
  assert.deepEqual(after.functions, baseline.functions, "function md5s and ACLs");
  assert.deepEqual(after, baseline, "triggers, columns, constraints, indexes, policies, grants, roles, bucket");
  return { equalsBaseline: true, functionsCompared: Object.keys(after.functions).length };
});

await proof.check("re-apply after rollback equals the first apply", async () => {
  for (const name of F.MIGRATIONS) env.psql(DB, F.sqlFile(name));
  assert.deepEqual(await fingerprint(), applied);
  return { equalsFirstApply: true };
});

await c.end();
await proof.finish();
