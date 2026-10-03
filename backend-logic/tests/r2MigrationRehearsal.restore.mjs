/**
 * Phase 8B round 2: rehearsal of the two migrations on the CURRENT-SCHEMA
 * PROOF ENVIRONMENT (a restore of the production schema, configuration rows
 * only, internal docker network; tests/helpers/currentSchemaProofDatabase.mjs),
 * through its Kong stand-in and PostgREST, with the real backend modules.
 *
 *   node tests/r2MigrationRehearsal.restore.mjs --state=/abs/state.json --container=<postgres container> [--out=/abs/receipt.json]
 *
 * Proves, on the production schema:
 *   - both migrations apply, twice (idempotent), and the readiness assertion
 *     inside the media migration holds;
 *   - backup: the pre-migration definitions are captured; rollback restores
 *     them; re-applying returns to the post-migration state;
 *   - a fence row (media_content_restrictions) now invalidates, attributed to
 *     the request that wrote it, through the gateway's real header path;
 *   - a read mark does not invalidate; a closure still does;
 *   - writes outside a request are not attributed; lookups consume and prune;
 *   - readiness reports a disabled trigger; anon cannot call the new RPCs;
 *   - session_ref is written (isdistinct, only when changed) and revoking a
 *     session detaches exactly its installation.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return [a.slice(2, i), a.slice(i + 1)]; }));
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DB = `postgres://postgres@${state.host}:5432/${state.databases.sealed}`;
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const MEDIA = "TRACK_B_2026-10-03_media_invalidation_closure.sql";
const SESSION = "TRACK_B_2026-10-03_push_session_ref.sql";
const BACKUP = opts.backup || join(tmpdir(), `r2-rehearsal-backup-${process.pid}.json`);
const receipt = { at: new Date().toISOString(), database: state.databases.sealed, steps: [] };
const step = (name, data = {}) => { receipt.steps.push({ name, ...data }); console.log(JSON.stringify({ step: name, ...data })); };

const psql = (sql) => execFileSync("docker", ["exec", "-i", opts.container, "psql", "-X", "-U", "postgres", "-d", state.databases.sealed, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const db = new pg.Client({ connectionString: DB, application_name: "r2_rehearsal" });
await db.connect();
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const generation = async () => BigInt((await one("select generation from media_cache_invalidation where scope='media'")).generation);

const FUNCTIONS = ["media_authority_change_v2", "enqueue_media_invalidation_v1", "media_cache_runtime_ready_v1"];
async function definitions() {
  const out = {};
  for (const name of FUNCTIONS) {
    const row = await one("select pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1", [name]);
    out[name] = row?.d || null;
  }
  return out;
}

try {
  // ── Backup (what the production apply records first) ──
  const before = await definitions();
  const beforeRelfilenode = (await one("select relfilenode from pg_class where oid='public.push_installations'::regclass")).relfilenode;
  step("backup", { functions: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, v ? `${v.length} chars` : null])), readyBefore: (await one("select media_cache_runtime_ready_v1() r")).r });
  writeFileSync(BACKUP, JSON.stringify(before));

  // ── Apply, twice each ──
  psql(SQL(MEDIA)); psql(SQL(MEDIA));
  psql(SQL(SESSION)); psql(SQL(SESSION));
  const afterRelfilenode = (await one("select relfilenode from pg_class where oid='public.push_installations'::regclass")).relfilenode;
  const catalog = await one(`select
    media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing,
    exists(select 1 from pg_trigger t where t.tgrelid='public.media_content_restrictions'::regclass and t.tgname='media_cache_invalidation' and t.tgenabled<>'D') fence_trigger,
    (select relrowsecurity from pg_class where oid='public.media_invalidation_requests'::regclass) requests_rls,
    (select json_agg(distinct grantee order by grantee) from information_schema.role_table_grants where table_name='media_invalidation_requests') requests_grantees,
    (select data_type from information_schema.columns where table_name='push_installations' and column_name='session_ref') session_ref_type`);
  assert.equal(catalog.ready, true); assert.deepEqual(catalog.missing, []); assert.equal(catalog.fence_trigger, true);
  assert.equal(afterRelfilenode, beforeRelfilenode, "adding session_ref did not rewrite push_installations");
  step("applied_twice", { ...catalog, pushInstallationsRewritten: afterRelfilenode !== beforeRelfilenode });

  // ── Seed (configuration-only restore has no people) ──
  let user;
  try {
    user = (await one(`insert into rora (username, name, password, email, birth_date) values ('r2_rehearsal_user','R2 Rehearsal','x','r2-rehearsal@example.invalid','1990-01-01') returning id`)).id;
  } catch {
    user = (await one(`insert into rora (username, name, password, email_enc, birth_date_enc, age_band, is_minor) values ('r2_rehearsal_user','R2 Rehearsal','x','sealed-rehearsal','sealed-rehearsal','25_34',false) returning id`)).id;
  }
  const post = (await one(`insert into rora_posts (user_id, post_type, visibility) values ($1,'post','public') returning id`, [user])).id;
  const thread = (await one(`insert into main_message_threads (kind) values ('dm') returning id`)).id;
  await db.query(`insert into main_message_participants (thread_id, user_id) values ($1,$2) on conflict do nothing`, [thread, user]);
  step("seeded", { user: Number(user), post: Number(post), thread: Number(thread) });

  // ── The real backend modules, through the gateway ──
  Object.assign(process.env, { SUPABASE_URL: state.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: state.jwt.serviceKey, LOG_LEVEL: "silent" });
  const { supabase } = await import("../shared/db.js");
  const { runWithRequestContext } = await import("../shared/requestContext.js");
  const { recordPostMediaRestriction } = await import("../mediaArch/mediaRestrictions.js");
  const { mediaRpc } = await import("../mediaArch/mediaInvalidation.js");
  const installations = await import("../pushArch/pushInstallationModel.js");
  const { sessionRowKey } = await import("../roraArch/services/protectedSessionStore.js");

  const inRequest = async (id, fn) => { const context = { requestId: id, wrote: false }; await runWithRequestContext(context, fn); return context; };

  // A fence row invalidates, attributed to the request that wrote it.
  let g0 = await generation();
  const fenceContext = await inRequest("r2-rehearsal-fence-000000001", async () => {
    const result = await recordPostMediaRestriction(post, "mature", { metadata: { storageObjects: [{ bucket: "r2-rehearsal", objectKey: "a.jpg" }] } });
    assert.equal(result.ok, true);
  });
  const fenceGeneration = await mediaRpc("media_request_generation_v1", { p_request_id: fenceContext.requestId }, supabase);
  let g1 = await generation();
  assert.ok(g1 > g0, "the fence write invalidated");
  assert.equal(BigInt(fenceGeneration), g1, "the receipt names exactly this request's generation");
  assert.equal(fenceContext.wrote, true);
  assert.equal(await mediaRpc("media_request_generation_v1", { p_request_id: fenceContext.requestId }, supabase), null, "consumed on read");
  step("fence_invalidates_and_attributes", { before: String(g0), after: String(g1), receipt: String(fenceGeneration) });

  // Releasing the fence (DELETE) invalidates too.
  g0 = await generation();
  const releaseContext = await inRequest("r2-rehearsal-release-00000001", async () => { await recordPostMediaRestriction(post, "general", {}); });
  assert.ok(BigInt(await mediaRpc("media_request_generation_v1", { p_request_id: releaseContext.requestId }, supabase)) > g0);
  step("fence_release_invalidates");

  // A read mark does not invalidate; a closure still does.
  g0 = await generation();
  const readContext = await inRequest("r2-rehearsal-read-0000000001", async () => {
    const { error } = await supabase.from("main_message_participants").update({ last_read_at: new Date().toISOString() }).eq("thread_id", thread).eq("user_id", user);
    assert.equal(error, null);
  });
  assert.equal(await generation(), g0, "a read mark is not a media change");
  assert.equal(await mediaRpc("media_request_generation_v1", { p_request_id: readContext.requestId }, supabase), null, "no receipt for a read");
  const closeContext = await inRequest("r2-rehearsal-close-000000001", async () => {
    const { error } = await supabase.from("main_message_participants").update({ closed_at: new Date().toISOString() }).eq("thread_id", thread).eq("user_id", user);
    assert.equal(error, null);
  });
  assert.ok(BigInt(await mediaRpc("media_request_generation_v1", { p_request_id: closeContext.requestId }, supabase)) > g0, "closure still invalidates");
  step("read_mark_ignored_closure_counts");

  // Writes outside a request are not attributed.
  const rowsBefore = Number((await one("select count(*) n from media_invalidation_requests")).n);
  await supabase.from("main_message_participants").update({ closed_at: null }).eq("thread_id", thread).eq("user_id", user);
  assert.equal(Number((await one("select count(*) n from media_invalidation_requests")).n), rowsBefore);
  step("no_attribution_outside_a_request");

  // Pruning: rows older than 15 minutes go on the next lookup.
  await db.query("insert into media_invalidation_requests(request_id, generation, recorded_at) values ('r2-rehearsal-stale-000000001', 1, now() - interval '20 minutes')");
  await mediaRpc("media_request_generation_v1", { p_request_id: "r2-rehearsal-none-0000000001" }, supabase);
  assert.equal(Number((await one("select count(*) n from media_invalidation_requests where request_id='r2-rehearsal-stale-000000001'")).n), 0);
  step("stale_rows_pruned");

  // Readiness reports a disabled trigger (rolled back).
  await db.query("begin");
  await db.query("alter table public.friends disable trigger media_cache_invalidation");
  const degraded = await one("select media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing");
  await db.query("rollback");
  assert.equal(degraded.ready, false); assert.deepEqual(degraded.missing, ["trigger:friends"]);
  step("readiness_reports_a_disabled_trigger", degraded);

  // anon cannot call the new RPCs.
  const anon = await fetch(`${state.supabaseUrl}/rest/v1/rpc/media_request_generation_v1`, { method: "POST", headers: { apikey: state.jwt.anonKey, authorization: `Bearer ${state.jwt.anonKey}`, "content-type": "application/json" }, body: JSON.stringify({ p_request_id: "r2-rehearsal-anon-0000000001" }) });
  assert.ok(anon.status === 401 || anon.status === 403 || anon.status === 404, `anon got ${anon.status}`);
  step("anon_refused", { status: anon.status });

  // session_ref: written only when changed; revoking a session detaches exactly its device.
  const mk = async (suffix) => (await one(`insert into push_installations (installation_id, platform, provider, app_namespace, environment, token_hash, token_sealed, expires_at, user_id, attached_at, attachment_revision)
    values (gen_random_uuid(), 'android', 'fcm', 'com.rorasocial.app', 'development', $1, 'sealed', now() + interval '30 days', $2, now(), 1) returning installation_id`, [`r2-rehearsal-token-hash-${suffix}`, user])).installation_id;
  const phoneA = await mk("aaaaaaaa"), phoneB = await mk("bbbbbbbb");
  // PostgREST learns about the new column from a NOTIFY. Two migrations
  // applied back to back can lose the second reload (observed here: the
  // cache kept the old column list). A SELECT passes straight through to
  // Postgres, so probe with an UPDATE (validated against the cache) that
  // matches no row, and re-notify until the cache knows the column. The
  // production procedure does the same.
  let cacheReady = false;
  for (let i = 0; i < 40 && !cacheReady; i += 1) {
    const { error } = await supabase.from("push_installations").update({ session_ref: null }).eq("installation_id", "00000000-0000-4000-8000-000000000000");
    cacheReady = !error;
    if (!cacheReady) { if (i % 6 === 0) await db.query("notify pgrst, 'reload schema'"); await new Promise((resolve) => setTimeout(resolve, 500)); }
  }
  step("postgrest_schema_cache_has_session_ref", { cacheReady });
  installations.resetSessionRefState();
  const refA = sessionRowKey("r2-rehearsal-session-A"), refB = sessionRowKey("r2-rehearsal-session-B");
  assert.equal(await installations.recordSessionRef({ installationId: phoneA, userId: user, sessionRef: refA }, supabase), true);
  assert.equal(await installations.recordSessionRef({ installationId: phoneB, userId: user, sessionRef: refB }, supabase), true);
  await installations.recordSessionRef({ installationId: phoneA, userId: user, sessionRef: refA }, supabase);
  const refs = (await db.query("select installation_id, session_ref, attachment_revision from push_installations where user_id=$1 order by installation_id", [user])).rows;
  assert.deepEqual(new Set(refs.map((r) => r.session_ref)), new Set([refA, refB]));
  const detached = await installations.detachForSessionRefs({ userId: user, sessionRefs: ["r2-rehearsal-session-A", refA], reason: "session_revoked" }, supabase);
  assert.equal(detached, 1);
  const after = Object.fromEntries((await db.query("select installation_id, user_id, attachment_revision from push_installations where user_id is not distinct from $1 or installation_id in ($2,$3)", [user, phoneA, phoneB])).rows.map((r) => [r.installation_id, r]));
  assert.equal(after[phoneA].user_id, null); assert.equal(Number(after[phoneA].attachment_revision), 2);
  assert.equal(Number(after[phoneB].user_id), Number(user)); assert.equal(Number(after[phoneB].attachment_revision), 1);
  assert.equal(await installations.detachForSessionRefs({ userId: user, sessionRefs: [sessionRowKey("a-browser-session")], reason: "session_revoked" }, supabase), 0, "a browser session detaches nothing");
  step("session_ref_detaches_exactly_its_device");

  // ── Rollback rehearsal, then re-apply ──
  const backup = JSON.parse(readFileSync(BACKUP, "utf8"));
  // CREATE OR REPLACE restores each function in place (same signature, grants
  // kept), in an order where nothing references a dropped object.
  psql(`BEGIN;
    DROP TRIGGER IF EXISTS media_cache_invalidation ON public.media_content_restrictions;
    ${backup.media_authority_change_v2};
    ${backup.media_cache_runtime_ready_v1};
    ${backup.enqueue_media_invalidation_v1};
    DROP FUNCTION IF EXISTS public.media_cache_runtime_missing_v1();
    DROP FUNCTION IF EXISTS public.media_request_generation_v1(text);
    DROP TABLE IF EXISTS public.media_invalidation_requests;
    ALTER TABLE public.push_installations DROP COLUMN IF EXISTS session_ref;
    COMMIT;`);
  const rolledBack = await definitions();
  for (const name of FUNCTIONS) assert.equal(rolledBack[name], before[name], `${name} restored`);
  const rbCatalog = await one(`select exists(select 1 from pg_trigger t where t.tgrelid='public.media_content_restrictions'::regclass and t.tgname='media_cache_invalidation') fence_trigger,
    to_regclass('public.media_invalidation_requests') requests_table,
    (select count(*)::int from information_schema.columns where table_name='push_installations' and column_name='session_ref') session_ref_columns,
    (select count(*)::int from pg_trigger t join pg_proc p on p.oid=t.tgfoid where p.proname in ('media_authority_change_v2','media_invalidation_trigger_v1')) authority_triggers`);
  assert.equal(rbCatalog.fence_trigger, false); assert.equal(rbCatalog.requests_table, null); assert.equal(rbCatalog.session_ref_columns, 0);
  assert.equal(rbCatalog.authority_triggers, 31, "the 31 existing authority triggers are intact");
  step("rollback_restores_previous_definitions", rbCatalog);
  psql(SQL(MEDIA)); psql(SQL(SESSION));
  assert.equal((await one("select media_cache_runtime_ready_v1() r")).r, true);
  step("reapplied_after_rollback");
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  receipt.error = String(error?.message || error).slice(0, 500);
  console.error(JSON.stringify({ result: "FAIL", error: receipt.error }));
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
  if (opts.out) writeFileSync(opts.out, JSON.stringify(receipt, null, 1));
}
