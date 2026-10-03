/**
 * Phase 8B round 3: rehearsal of TRACK_B_2026-10-03_media_byte_authority_closure.sql
 * (and its rollback) on a FRESH clone of the CURRENT-SCHEMA PROOF ENVIRONMENT
 * (a restore of the production schema, configuration rows only, internal docker
 * network; tests/helpers/currentSchemaProofDatabase.mjs).
 *
 *   sg docker -c "node tests/r3MediaAuthorityClosure.restore.mjs --state=/abs/state.json [--out=/abs/receipt.json] [--keep]"
 *
 * Proves, on the production schema:
 *   1. the clone `r3_media_rehearsal` (template `schema_current`, never modified)
 *      brought to production's state with the round-2 migrations carries the
 *      four functions the migration replaces with production's exact md5s;
 *   2. the migration applies as postgres with psql ON_ERROR_STOP, twice;
 *   3. catalog: the four definitions changed and are stable on re-apply, the
 *      trigger on verse_platform_containment exists and is enabled, the new
 *      media_jsonb_truthy_v1 is EXECUTE for service_role only, readiness is true
 *      with nothing missing over 33 authority tables;
 *   4. runtime identity: authorize_owned_media answers through PostgREST as
 *      service_role (a JWT minted per run for this clone's PostgREST and never
 *      printed: the state file keeps only pre-minted, expiring JWTs);
 *   5. behaviour: an archived work's bytes reach its author only; quarantine
 *      refuses post bytes and resources, 'restricted' and a lift restore them;
 *      a private author's bytes reach the author only; predefined followers /
 *      verse_only bytes stay with the author; visible+pending_review denies;
 *      controls are unchanged (public Main post, public Verse post, profile
 *      picture, a DM attachment for a participant);
 *   6. containment INSERT, UPDATE and DELETE each advance the invalidation
 *      generation;
 *   7. the rollback file restores production's four md5s, removes the trigger
 *      and the helper, keeps readiness true over 32 tables, and the previous
 *      behaviour returns;
 *   8. re-applying returns to 33 tables and the closed behaviour.
 *
 * The receipt (steps, pass/fail, md5s, timings; no secrets) goes to
 * docs/reports/phase8b-round3-server-device-support-2026-10-03-evidence/media-authority-rehearsal.json.
 * The PostgREST container is always removed; the clone is dropped unless --keep.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DATABASE = "r3_media_rehearsal";
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-round3-server-device-support-2026-10-03-evidence/media-authority-rehearsal.json", import.meta.url));
const sqlText = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const MIGRATION = "TRACK_B_2026-10-03_media_byte_authority_closure.sql";
const ROLLBACK = "TRACK_B_2026-10-03_media_byte_authority_closure.rollback.sql";
const PRODUCTION_STATE = ["TRACK_B_2026-10-03_media_invalidation_closure.sql", "TRACK_B_2026-10-03_push_session_ref.sql"];
// Production before the migration: md5(pg_get_functiondef(...)), read-only on 2026-10-03.
const PRODUCTION_MD5 = {
  "public.media_verse_is_available_v1(bigint)": "11a92b2bc588ac3c9a83f765cbe704aa",
  "public.authorize_owned_media_v4(uuid,bigint)": "730ec4a9c0a95dfe862726f4000b6b17",
  "public.media_authority_change_v2()": "6f2dffae4027165d4d62fbe8f668b7b5",
  "public.media_cache_runtime_missing_v1()": "b67d890b8146ea3ca29718c10bd2d2f0",
};
const FUNCTIONS = Object.keys(PRODUCTION_MD5);

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psql = (sql) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sql);
const restName = `${state.network}-r3-media-rehearsal-rest`;

const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current, network: state.network,
  migration: { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)) }, rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) },
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })),
  productionMd5BeforeMigration: PRODUCTION_MD5, md5: {}, steps: [],
};
let db;
async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
    console.log(JSON.stringify({ step: name, pass: true, ms: Date.now() - started }));
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.message || error).slice(0, 600) });
    throw error;
  }
}
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const md5s = async () => Object.fromEntries(await Promise.all(FUNCTIONS.map(async (sig) => [sig,
  (await one("SELECT md5(pg_get_functiondef($1::regprocedure)) m", [sig])).m])));
const generation = async () => BigInt((await one("SELECT generation FROM media_cache_invalidation WHERE scope='media'")).generation);
const catalog = async () => one(`SELECT media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing,
  (SELECT count(DISTINCT tr.tgrelid)::int FROM pg_trigger tr JOIN pg_proc fn ON fn.oid=tr.tgfoid WHERE NOT tr.tgisinternal AND tr.tgenabled<>'D'
     AND fn.proname IN ('media_authority_change_v2','media_invalidation_trigger_v1')) authority_tables,
  (SELECT cardinality(regexp_split_to_array(substring(pg_get_functiondef('public.media_cache_runtime_missing_v1()'::regprocedure)
     FROM 'unnest\\(ARRAY\\[\\s*(''account_deactivation_requests''[^]]*)\\]\\) t'), ','))) readiness_list,
  (SELECT coalesce(json_agg(json_build_object('name', tgname, 'enabled', tgenabled<>'D', 'function', p.proname) ORDER BY tgname), '[]'::json)
     FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid='public.verse_platform_containment'::regclass AND NOT t.tgisinternal) containment_triggers,
  to_regprocedure('public.media_jsonb_truthy_v1(jsonb)') IS NOT NULL truthy_exists`);

// ─── Fixture vocabulary (synthetic ids 996xx) ───────────────────────────────
const U = { AUTH: 99601, MEM: 99602, NON: 99603, PART: 99604, PRIV: 99605, PPRIV: 99606 };
const V = { V1: 99611, V2: 99612, VP: 99619 };
const pid = (user, verse) => 99600000 + (user - 99600) * 100 + (verse == null ? 99 : verse - 99600);
const STORAGE = "https://storage.rehearsal.invalid";
const O = {};
const allowed = async (label, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media($1::uuid,$2::bigint)", [O[label].id, viewer])).n === 1;
const resourceServed = async () => (await one("SELECT authorize_public_resource_media('rora-media',$1) ok", [O.RES.key])).ok;

async function object(label, owner) {
  const id = randomUUID();
  const key = `r3-media-rehearsal/${label}.jpg`;
  const url = `${STORAGE}/storage/v1/object/public/rora-media/${key}`;
  O[label] = { id, key, url };
  await db.query("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, provenance, legacy_urls) VALUES ($1,'rora-media',$2,$3,'upload',ARRAY[$4])", [id, key, owner, url]);
  // The persisted Verse media entry: Storage URL + storagePath.
  return JSON.stringify([{ id: randomUUID(), kind: "image", url, storagePath: key, isCover: true }]);
}
async function post(id, { user, persona = null, verseId = null, verseType = null, visibility = "public", metadata = {}, label }) {
  await db.query(`INSERT INTO rora_posts(id, user_id, verse_subaccount_id, post_type, visibility, verse_type, verse_id, scope, metadata, media)
    VALUES ($1,$2,$3,'post',$4,$5,$6,$7,$8,$9)`, [id, user, persona, visibility, verseType, verseId, verseId == null ? "shell" : "verse",
    JSON.stringify(metadata), await object(label, user)]);
}

async function seed() {
  for (const [name, id] of Object.entries(U)) {
    await db.query("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1,$2,'R3 rehearsal',$3,'synthetic','1990-01-01')",
      [id, `r3-media-${name.toLowerCase()}`, `r3-media-${name.toLowerCase()}@example.invalid`]);
  }
  await db.query("INSERT INTO media_trusted_origins(origin, storage_origin, api_origin) VALUES ($1, true, false)", [STORAGE]);
  const verse = (id, owner, predefined, template) => db.query(
    "INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key) VALUES ($1,$2,$3,'active','public',$4,'{}',$5)",
    [id, owner, predefined, `r3-media-${id}`, template]);
  await verse(V.V1, U.AUTH, false, "editorial_journal");
  await verse(V.V2, U.AUTH, false, "aesthetic_club");
  await verse(V.VP, null, true, "aesthetics");
  await db.query("INSERT INTO verse_recipe_instances(verse_id, archetype_key, recipe_key, status) VALUES ($1,'editorial_journal','reader','active')", [V.V1]);
  const persona = (user, verseId, type, accSettings = {}) => db.query("INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES ($1,$2,$3,$4,$5)",
    [pid(user, verseId), user, verseId, type, JSON.stringify(accSettings)]);
  const seat = (verseId, user, role, subaccount) => db.query("INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,$4,'active')",
    [verseId, user, subaccount, role]);
  await persona(U.AUTH, V.V1, "editorial_journal"); await seat(V.V1, U.AUTH, "owner", pid(U.AUTH, V.V1));
  await persona(U.MEM, V.V1, "editorial_journal"); await seat(V.V1, U.MEM, "member", pid(U.MEM, V.V1));
  // A private self-Verse author: privacy lives on the persona (persistRuntimeViewerSettings).
  await persona(U.PRIV, V.V1, "editorial_journal", { verse_settings: { privacy: { accountPrivate: true } } }); await seat(V.V1, U.PRIV, "member", pid(U.PRIV, V.V1));
  await persona(U.AUTH, V.V2, "aesthetic_club"); await seat(V.V2, U.AUTH, "owner", pid(U.AUTH, V.V2));
  await persona(U.MEM, V.V2, "aesthetic_club"); await seat(V.V2, U.MEM, "member", pid(U.MEM, V.V2));
  for (const user of [U.AUTH, U.MEM, U.PPRIV]) { await persona(user, null, "aesthetics"); await seat(V.VP, user, "member", pid(user, null)); }
  // A private predefined author: privacy lives in verse_user_settings.
  await db.query("INSERT INTO verse_user_settings(user_id, verse_type, settings) VALUES ($1,'aesthetics','{\"privacy\":{\"accountPrivate\":true}}')", [U.PPRIV]);

  // Controls.
  await post(99651, { user: U.AUTH, label: "MAIN" });
  await post(99652, { user: U.AUTH, persona: pid(U.AUTH, V.V1), verseId: String(V.V1), verseType: "self_verse", label: "VERSE" });
  await object("PROFILE", U.AUTH);
  await db.query("INSERT INTO user_profiles(user_id, profile_picture) VALUES ($1,$2)", [U.AUTH, O.PROFILE.url]);
  await object("DM", U.AUTH);
  const thread = (await one("INSERT INTO main_message_threads(kind) VALUES ('dm') RETURNING id")).id;
  await db.query("INSERT INTO main_message_participants(thread_id, user_id) VALUES ($1,$2), ($1,$3)", [thread, U.AUTH, U.PART]);
  await db.query("INSERT INTO main_messages(thread_id, sender_id, body, attachments) VALUES ($1,$2,'synthetic',$3)",
    [thread, U.AUTH, JSON.stringify([{ url: O.DM.url, storagePath: O.DM.key, kind: "image" }])]);
  // The closed rows.
  await post(99653, { user: U.AUTH, persona: pid(U.AUTH, V.V1), verseId: String(V.V1), verseType: "self_verse", label: "ARCH",
    metadata: { reader: { kind: "work", title: "Rehearsal work", publishedAt: "2026-09-01T00:00:00Z", featured: false, discussionEnabled: false, resourceIds: [], coverResourceId: null } } });
  await post(99654, { user: U.AUTH, persona: pid(U.AUTH, V.V2), verseId: String(V.V2), verseType: "self_verse", label: "QUAR" });
  O.RES = { key: "r3-media-rehearsal/RES.jpg" };
  await db.query(`INSERT INTO verse_resources(id, verse_id, resource_type, title, visibility, status, moderation_status, storage_bucket, storage_object_key, created_by_user_id, created_by_subaccount_id, storage_access_mode)
    VALUES ($1,$2,'image','Rehearsal resource','public','active','clean','rora-media',$3,$4,$5,'public')`, [randomUUID(), V.V2, O.RES.key, U.AUTH, pid(U.AUTH, V.V2)]);
  await post(99655, { user: U.PRIV, persona: pid(U.PRIV, V.V1), verseId: String(V.V1), verseType: "self_verse", label: "PRIV" });
  await post(99656, { user: U.PPRIV, persona: pid(U.PPRIV, null), verseId: "aesthetics", verseType: "aesthetics", visibility: "followers", label: "PPRIV" });
  await post(99657, { user: U.AUTH, persona: pid(U.AUTH, null), verseId: "aesthetics", verseType: "aesthetics", visibility: "followers", label: "PFOL" });
  await post(99658, { user: U.AUTH, persona: pid(U.AUTH, null), verseId: "aesthetics", verseType: "aesthetics", visibility: "verse_only", label: "PVO" });
  await post(99659, { user: U.AUTH, persona: pid(U.AUTH, V.V1), verseId: String(V.V1), verseType: "self_verse", label: "D8" });
  await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, verse_type, visibility_state, decision_state, owner_user_id)
    VALUES ('post','99659','verse','self_verse','visible','pending_review',$1)`, [U.AUTH]);
  O.ACCOUNT = (await one("INSERT INTO privileged_accounts(username, password_hash, totp_secret, tier) VALUES ('r3-media-rehearsal','synthetic','synthetic','admin') RETURNING id")).id;
  return { users: Object.keys(U).length, objects: Object.keys(O).filter((k) => O[k]?.key).length, thread: Number(thread) };
}

// Each cell: [label, viewerName, viewerId, expected]. Expected values are the CLOSED behaviour.
const VIEW = { ANON: null, ...U };
const cell = (label, viewer, expected) => [label, viewer, VIEW[viewer], expected];
const CONTROLS = [
  cell("MAIN", "ANON", true), cell("MAIN", "NON", true),
  cell("VERSE", "ANON", true), cell("VERSE", "NON", true), cell("VERSE", "MEM", true),
  cell("PROFILE", "ANON", true),
  cell("DM", "PART", true), cell("DM", "NON", false), cell("DM", "ANON", false),
];
const STATIC_CLOSED = [
  cell("PRIV", "ANON", false), cell("PRIV", "NON", false), cell("PRIV", "MEM", false), cell("PRIV", "PRIV", true),
  cell("PPRIV", "MEM", false), cell("PPRIV", "PPRIV", true),
  cell("PFOL", "MEM", false), cell("PFOL", "ANON", false), cell("PFOL", "AUTH", true),
  cell("PVO", "MEM", false), cell("PVO", "AUTH", true),
  cell("D8", "ANON", false), cell("D8", "AUTH", false),
];
async function check(cells) {
  const out = [];
  for (const [label, viewer, id, expected] of cells) out.push({ object: label, viewer, expected, observed: await allowed(label, id) });
  const failed = out.filter((c) => c.expected !== c.observed);
  return { cells: out, failed };
}
async function assertCells(cells, what) {
  const result = await check(cells);
  assert.deepEqual(result.failed, [], `${what}: ${JSON.stringify(result.failed)}`);
  return result.cells.map((c) => `${c.object}/${c.viewer}=${c.observed ? "allowed" : "denied"}`);
}
async function readerWork(operation) {
  const updatedAt = (await one("SELECT updated_at::text u FROM rora_posts WHERE id=99653")).u;
  return (await one("SELECT outcome FROM mutate_reader_work_v1($1,$2,$3,$4::timestamptz,$5,$6,$7,'{}'::jsonb)",
    [V.V1, 99653, U.AUTH, updatedAt, randomUUID(), sha256(`r3-media-rehearsal-${operation}-${randomUUID()}`), operation])).outcome;
}

let restUrl = null;
try {
  // ── 1. Fresh clone at production's state ──
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    for (const file of PRODUCTION_STATE) psql(sqlText(file));
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: "r3_media_rehearsal" });
    await db.connect();
    receipt.md5.previous = await md5s();
    assert.deepEqual(receipt.md5.previous, PRODUCTION_MD5, "the clone carries production's definitions");
    const before = await catalog();
    assert.equal(before.ready, true); assert.deepEqual(before.missing, []); assert.equal(before.authority_tables, 32);
    assert.equal(before.readiness_list, 32); assert.deepEqual(before.containment_triggers, []); assert.equal(before.truthy_exists, false);
    receipt.catalogBefore = before;
    return { template: cloned.template, applied: PRODUCTION_STATE, equalsProduction: true, ...before };
  });
  const seeded = await (async () => { let s; await step("seeded", async () => (s = await seed())); return s; })();

  // ── 2. Apply, twice ──
  await step("apply_twice", async () => {
    psql(sqlText(MIGRATION));
    receipt.md5.afterApply = await md5s();
    psql(sqlText(MIGRATION));
    const again = await md5s();
    for (const sig of FUNCTIONS) assert.notEqual(receipt.md5.afterApply[sig], PRODUCTION_MD5[sig], `${sig} changed`);
    assert.deepEqual(again, receipt.md5.afterApply, "re-applying is a no-op");
    return { md5AfterApply: receipt.md5.afterApply, idempotent: true };
  });

  // ── 3. Catalog ──
  await step("catalog_after_apply", async () => {
    const c = await catalog();
    assert.equal(c.ready, true); assert.deepEqual(c.missing, []); assert.equal(c.authority_tables, 33); assert.equal(c.readiness_list, 33);
    assert.deepEqual(c.containment_triggers, [{ name: "media_cache_invalidation", enabled: true, function: "media_authority_change_v2" }]);
    assert.equal(c.truthy_exists, true);
    const defs = await one(`SELECT pg_get_functiondef('public.media_verse_is_available_v1(bigint)'::regprocedure) a,
      pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure) b, pg_get_functiondef('public.media_authority_change_v2()'::regprocedure) c`);
    assert.match(defs.a, /verse_platform_containment c WHERE c\.verse_id=v\.verse_id AND c\.state='quarantined'/);
    assert.match(defs.b, /media_jsonb_truthy_v1\(r\.metadata->'reader'->'archivedAt'\)/);
    assert.match(defs.b, /NOT r\.resolved_predefined/);
    assert.match(defs.b, /decision_state='pending_review'/);
    assert.match(defs.c, /'media_content_restrictions','verse_platform_containment'\) THEN RETURN NULL/);
    const grants = await one(`SELECT has_function_privilege('service_role','public.media_jsonb_truthy_v1(jsonb)','EXECUTE') service_role,
      has_function_privilege('anon','public.media_jsonb_truthy_v1(jsonb)','EXECUTE') anon,
      has_function_privilege('authenticated','public.media_jsonb_truthy_v1(jsonb)','EXECUTE') authenticated,
      EXISTS(SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             WHERE p.oid='public.media_jsonb_truthy_v1(jsonb)'::regprocedure AND a.grantee=0 AND a.privilege_type='EXECUTE') public_execute,
      (SELECT md5(coalesce(proacl::text,'')) FROM pg_proc WHERE oid='public.authorize_owned_media_v4(uuid,bigint)'::regprocedure) v4_acl`);
    assert.deepEqual({ service_role: grants.service_role, anon: grants.anon, authenticated: grants.authenticated, public_execute: grants.public_execute },
      { service_role: true, anon: false, authenticated: false, public_execute: false });
    return { ...c, grants };
  });

  // ── 4. Runtime identity: PostgREST as service_role ──
  await step("runtime_identity_postgrest_service_role", async () => {
    const secret = randomBytes(48).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 3600 }, secret);
    const anonKey = hs256({ role: "anon", iat: now, exp: now + 3600 }, secret);
    try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
    docker(["run", "-d", "--name", restName, "--network", state.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
      "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${DATABASE}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
      "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
      "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
    restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
    const until = Date.now() + 60_000;
    while (Date.now() < until) {
      try { if ((await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    const rpc = async (fn, body, key) => {
      const response = await fetch(`${restUrl}/rpc/${fn}`, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: response.status, body: response.ok ? await response.json() : null };
    };
    assert.equal(await readerWork("archive"), "accepted");
    const control = await rpc("authorize_owned_media", { p_id: O.VERSE.id, p_viewer: null }, serviceKey);
    const archivedAnonymous = await rpc("authorize_owned_media", { p_id: O.ARCH.id, p_viewer: null }, serviceKey);
    const archivedAuthor = await rpc("authorize_owned_media", { p_id: O.ARCH.id, p_viewer: U.AUTH }, serviceKey);
    const truthy = await rpc("media_jsonb_truthy_v1", { p: true }, serviceKey);
    const anonTruthy = await rpc("media_jsonb_truthy_v1", { p: true }, anonKey);
    const anonAuthority = await rpc("authorize_owned_media", { p_id: O.VERSE.id, p_viewer: null }, anonKey);
    const anonMayExecuteAuthority = (await one("SELECT has_function_privilege('anon','public.authorize_owned_media(uuid,bigint)','EXECUTE') a")).a;
    assert.equal(control.status, 200); assert.equal(control.body.length, 1, "control object served to anonymous authority");
    assert.equal(archivedAnonymous.status, 200); assert.equal(archivedAnonymous.body.length, 0, "archived work refused to anonymous authority");
    assert.equal(archivedAuthor.status, 200); assert.equal(archivedAuthor.body.length, 1, "archived work served to its author");
    assert.equal(truthy.status, 200); assert.equal(truthy.body, true);
    assert.ok([401, 403, 404].includes(anonTruthy.status), `anon got ${anonTruthy.status} on media_jsonb_truthy_v1`);
    assert.equal([401, 403, 404].includes(anonAuthority.status), !anonMayExecuteAuthority, "anon refusal matches the catalog grant");
    return { postgrest: "v14.12, per-run JWT secret (never printed)", control: { status: control.status, rows: control.body.length },
      archivedAnonymous: { status: archivedAnonymous.status, rows: archivedAnonymous.body.length }, archivedAuthor: { status: archivedAuthor.status, rows: archivedAuthor.body.length },
      truthyServiceRole: truthy.status, truthyAnon: anonTruthy.status, authorityAnon: anonAuthority.status };
  });

  // ── 5. Behaviour cells ──
  await step("behaviour_controls_unchanged", async () => ({ cells: await assertCells(CONTROLS, "controls") }));
  await step("behaviour_archive_author_only", async () => ({ cells: await assertCells([
    cell("ARCH", "ANON", false), cell("ARCH", "NON", false), cell("ARCH", "MEM", false), cell("ARCH", "AUTH", true)], "archive") }));
  await step("behaviour_private_author_predefined_followers_d8", async () => ({ cells: await assertCells(STATIC_CLOSED, "static closed cells") }));

  // ── 5 + 6. Quarantine, restricted, lift: each containment write invalidates ──
  await step("containment_insert_update_delete", async () => {
    const out = [];
    const write = async (name, sql, params) => {
      const g0 = await generation();
      await db.query(sql, params);
      const g1 = await generation();
      const row = { write: name, generationBefore: String(g0), generationAfter: String(g1), advanced: g1 > g0,
        post: { ANON: await allowed("QUAR", null), MEM: await allowed("QUAR", U.MEM), AUTH: await allowed("QUAR", U.AUTH) }, resource: await resourceServed() };
      out.push(row);
      assert.equal(row.advanced, true, `${name} advanced the generation`);
      return row;
    };
    assert.equal(await allowed("QUAR", null), true); assert.equal(await resourceServed(), true);
    const q1 = await write("INSERT quarantined", `INSERT INTO verse_platform_containment(verse_id, state, reason, applied_at, applied_by_account_id, applied_by_tier, updated_at)
      VALUES ($1,'quarantined','r3 media rehearsal containment', now(), $2, 'admin', now())`, [V.V2, O.ACCOUNT]);
    assert.deepEqual(q1.post, { ANON: false, MEM: false, AUTH: false }); assert.equal(q1.resource, false);
    const r1 = await write("UPDATE to restricted", "UPDATE verse_platform_containment SET state='restricted', updated_at=now() WHERE verse_id=$1", [V.V2]);
    assert.deepEqual(r1.post, { ANON: true, MEM: true, AUTH: true }); assert.equal(r1.resource, true);
    const q2 = await write("UPDATE to quarantined", "UPDATE verse_platform_containment SET state='quarantined', updated_at=now() WHERE verse_id=$1", [V.V2]);
    assert.deepEqual(q2.post, { ANON: false, MEM: false, AUTH: false }); assert.equal(q2.resource, false);
    const lift = await write("DELETE (lift)", "DELETE FROM verse_platform_containment WHERE verse_id=$1", [V.V2]);
    assert.deepEqual(lift.post, { ANON: true, MEM: true, AUTH: true }); assert.equal(lift.resource, true);
    return { writes: out };
  });

  // ── 7. Rollback ──
  await step("rollback_restores_previous_definitions", async () => {
    psql(sqlText(ROLLBACK));
    receipt.md5.afterRollback = await md5s();
    assert.deepEqual(receipt.md5.afterRollback, PRODUCTION_MD5, "production's definitions restored");
    const c = await catalog();
    assert.equal(c.ready, true); assert.deepEqual(c.missing, []); assert.equal(c.authority_tables, 32); assert.equal(c.readiness_list, 32);
    assert.deepEqual(c.containment_triggers, []); assert.equal(c.truthy_exists, false);
    // The previous rules are back (the leak cells this migration closes answer as before).
    const previous = await check([cell("ARCH", "ANON", true), cell("PRIV", "ANON", true), cell("PFOL", "MEM", true), cell("D8", "ANON", true)]);
    assert.deepEqual(previous.failed, [], "previous behaviour returns");
    const g0 = await generation();
    await db.query(`INSERT INTO verse_platform_containment(verse_id, state, reason, applied_at, applied_by_account_id, applied_by_tier, updated_at)
      VALUES ($1,'quarantined','r3 media rehearsal containment', now(), $2, 'admin', now())`, [V.V2, O.ACCOUNT]);
    const quarantinedServed = await allowed("QUAR", null);
    await db.query("DELETE FROM verse_platform_containment WHERE verse_id=$1", [V.V2]);
    const g1 = await generation();
    assert.equal(g1, g0, "no containment trigger after rollback"); assert.equal(quarantinedServed, true, "previous rule ignores quarantine");
    return { md5AfterRollback: receipt.md5.afterRollback, ...c, previousBehaviour: previous.cells, containmentWithoutTrigger: { generationBefore: String(g0), generationAfter: String(g1), quarantinedServed } };
  });

  // ── 8. Re-apply ──
  await step("reapply_after_rollback", async () => {
    psql(sqlText(MIGRATION));
    receipt.md5.afterReapply = await md5s();
    assert.deepEqual(receipt.md5.afterReapply, receipt.md5.afterApply);
    const c = await catalog();
    assert.equal(c.ready, true); assert.deepEqual(c.missing, []); assert.equal(c.authority_tables, 33); assert.equal(c.readiness_list, 33);
    const closed = await assertCells([cell("ARCH", "ANON", false), cell("ARCH", "AUTH", true), ...STATIC_CLOSED, ...CONTROLS], "closed again");
    assert.equal(await readerWork("restore"), "accepted");
    const restored = await allowed("ARCH", null);
    assert.equal(restored, true, "restoring the work re-opens its bytes");
    return { md5AfterReapply: receipt.md5.afterReapply, ready: c.ready, authority_tables: c.authority_tables, cells: closed, restoredWorkServedAnonymously: restored };
  });
  receipt.seeded = seeded;
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  receipt.error = String(error?.message || error).slice(0, 800);
  console.error(JSON.stringify({ result: "FAIL", error: receipt.error }));
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
  try { docker(["rm", "-f", restName]); } catch { /* gone */ }
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  receipt.totalMs = Date.parse(receipt.finishedAt) - Date.parse(receipt.at);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, receipt: OUT }));
}
