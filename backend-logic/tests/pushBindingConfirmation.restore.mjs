/**
 * Phase 8B follow-up: rehearsal of TRACK_B_2026-10-03_push_binding_confirmation.sql
 * (and its rollback) on a FRESH clone of the CURRENT-SCHEMA PROOF ENVIRONMENT
 * (a restore of the production schema, configuration rows only, internal docker
 * network; tests/helpers/currentSchemaProofDatabase.mjs).
 *
 *   sg docker -c "node tests/pushBindingConfirmation.restore.mjs --state=/abs/state.json [--out=/abs/receipt.json] [--keep]"
 *
 * Proves, on the production schema:
 *   1. the clone (template `schema_current`, never modified), brought to
 *      production's push state, has exactly production's push_installations
 *      and session columns (read-only catalog read of production, 2026-10-03
 *      ~21:30Z, recorded below);
 *   2. the migration applies twice with psql ON_ERROR_STOP, catalog-only (no
 *      table rewrite: the relfilenode is unchanged and the default is a fast
 *      "missing" value), rows that existed before read as confirmed, and a
 *      row inserted the old way (no column named) is confirmed by default;
 *   3. the settle function, run AS service_role: confirms an aged unconfirmed
 *      binding whose writing session is live and the account's; detaches one
 *      whose session is gone, one whose session belongs to another account
 *      and one that names no session (revision bumped, reason recorded);
 *      leaves alone a young one, a confirmed one and an unattached one; is
 *      idempotent; EXECUTE is service_role's only;
 *   4. the rollback removes the function, the index and the column and leaves
 *      the table as production has it; re-applying after it works.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { clone } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DATABASE = "p8f_push_confirmation";
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-followup-server-2026-10-03-evidence/push-binding-confirmation-rehearsal.json", import.meta.url));
const sqlText = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const MIGRATION = "TRACK_B_2026-10-03_push_binding_confirmation.sql";
const ROLLBACK = "TRACK_B_2026-10-03_push_binding_confirmation.rollback.sql";
// The push migrations production has applied since the template's recovery point (idempotent).
const PRODUCTION_STATE = ["TRACK_B_2026-10-02_push_protocol_v2.sql", "TRACK_B_2026-10-03_push_session_ref.sql"];
// Production, read-only catalog read (information_schema.columns), 2026-10-03 ~21:30Z.
const PRODUCTION_COLUMNS = {
  push_installations: ["id", "installation_id", "platform", "provider", "app_namespace", "environment", "token_hash", "token_sealed",
    "token_updated_at", "user_id", "attachment_revision", "attached_at", "detached_at", "detached_reason", "notifications_enabled",
    "expires_at", "last_seen_at", "failure_count", "disabled_at", "disabled_reason", "created_at", "protocol", "session_ref"],
  session: ["sid", "sess", "expire"],
};

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psql = (sql) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sql);

const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current, network: state.network,
  migration: { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)) }, rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) },
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })), steps: [],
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
const columns = async (table) => (await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position", [table])).rows.map((r) => r.column_name);
const catalog = async () => one(`SELECT
  (SELECT md5(pg_get_functiondef(p.oid)) FROM pg_proc p WHERE p.oid = to_regprocedure('public.push_settle_unconfirmed_bindings_v1(integer,integer)')) fn_md5,
  (SELECT pg_get_expr(d.adbin, d.adrelid) FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
    WHERE a.attrelid = 'public.push_installations'::regclass AND a.attname = 'binding_confirmed_at') column_default,
  (SELECT a.atthasmissing FROM pg_attribute a WHERE a.attrelid = 'public.push_installations'::regclass AND a.attname = 'binding_confirmed_at') fast_default,
  (SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='push_installations_unconfirmed_idx') index_def,
  pg_relation_filenode('public.push_installations') filenode`);

// ─── Fixture (synthetic ids 998xx, synthetic session keys) ──────────────────
const U = { OLD: 99801, LIVE: 99802, GONE: 99803, YOUNG: 99804, FOREIGN: 99805, NOLABEL: 99806, CONFIRMED: 99807, LEGACY_INSERT: 99808 };
const KEY = { LIVE: "p8f-rehearsal-live-session-key-0001", GONE: "p8f-rehearsal-gone-session-key-0002", FOREIGN: "p8f-rehearsal-foreign-session-key-03" };
const I = {};
async function installation(label, { user, sessionRef = null, confirmed = undefined, lastSeenMinutesAgo = 0 } = {}) {
  const id = randomUUID();
  I[label] = id;
  const confirmedColumn = confirmed === undefined ? "" : ", binding_confirmed_at";
  const confirmedValue = confirmed === undefined ? "" : `, ${confirmed ? "now()" : "NULL"}`;
  await db.query(`INSERT INTO push_installations (installation_id, platform, provider, app_namespace, environment, token_hash, token_sealed,
      user_id, attachment_revision, attached_at, expires_at, last_seen_at, session_ref${confirmedColumn})
    VALUES ($1, 'android', 'fcm', 'com.rorasocial.rehearsal', 'development', $2, 'sealed-synthetic', $3, 3, CASE WHEN $3::bigint IS NULL THEN NULL ELSE now() END,
      now() + interval '90 days', now() - make_interval(mins => $4), $5${confirmedValue})`,
  [id, `synthetic-token-hash-${label}-${id}`, user, lastSeenMinutesAgo, sessionRef]);
  return id;
}
const rowOf = async (label) => one(`SELECT user_id, attachment_revision, detached_reason, binding_confirmed_at IS NOT NULL confirmed
  FROM push_installations WHERE installation_id = $1`, [I[label]]);

try {
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    for (const file of PRODUCTION_STATE) psql(sqlText(file));
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: "p8f_push_confirmation" });
    await db.connect();
    const found = { push_installations: await columns("push_installations"), session: await columns("session") };
    assert.deepEqual(found, PRODUCTION_COLUMNS, "the clone's push_installations and session columns are production's");
    assert.equal((await catalog()).fn_md5, null, "no settle function before the migration");
    await installation("old", { user: U.OLD, sessionRef: KEY.GONE });
    return { template: cloned.template, applied: PRODUCTION_STATE, equalsProduction: true };
  });

  let first;
  await step("apply_twice_catalog_only", async () => {
    const filenodeBefore = (await one("SELECT pg_relation_filenode('public.push_installations') f")).f;
    const started = Date.now();
    psql(sqlText(MIGRATION));
    const applyMs = Date.now() - started;
    first = await catalog();
    psql(sqlText(MIGRATION));
    const second = await catalog();
    assert.deepEqual(second, first, "re-applying is a no-op");
    assert.equal(first.filenode, filenodeBefore, "no table rewrite");
    assert.equal(first.fast_default, true, "the existing rows read the default without a rewrite");
    assert.equal(first.column_default, "now()");
    assert.match(first.index_def, /WHERE \(\(binding_confirmed_at IS NULL\) AND \(user_id IS NOT NULL\)\)/);
    assert.equal((await rowOf("old")).confirmed, true, "a binding that existed before the migration is confirmed");
    const grants = await one(`SELECT
      has_function_privilege('service_role','public.push_settle_unconfirmed_bindings_v1(integer,integer)','EXECUTE') service,
      has_function_privilege('anon','public.push_settle_unconfirmed_bindings_v1(integer,integer)','EXECUTE') anon,
      has_function_privilege('authenticated','public.push_settle_unconfirmed_bindings_v1(integer,integer)','EXECUTE') authenticated,
      has_function_privilege('public','public.push_settle_unconfirmed_bindings_v1(integer,integer)','EXECUTE') public_role,
      (SELECT prosecdef FROM pg_proc WHERE oid = 'public.push_settle_unconfirmed_bindings_v1(integer,integer)'::regprocedure) security_definer,
      (SELECT proconfig FROM pg_proc WHERE oid = 'public.push_settle_unconfirmed_bindings_v1(integer,integer)'::regprocedure) config`);
    assert.deepEqual({ service: grants.service, anon: grants.anon, authenticated: grants.authenticated, public_role: grants.public_role, security_definer: grants.security_definer },
      { service: true, anon: false, authenticated: false, public_role: false, security_definer: true });
    assert.deepEqual(grants.config, ["search_path=pg_catalog, public"]);
    return { applyMs, catalog: first, grants };
  });

  await step("old_writer_inserts_confirmed", async () => {
    await installation("legacy_insert", { user: U.LEGACY_INSERT, sessionRef: KEY.GONE }); // names no binding_confirmed_at
    assert.equal((await rowOf("legacy_insert")).confirmed, true, "code that predates the column writes confirmed bindings, as before");
    return { confirmedByDefault: true };
  });

  await step("settle_as_service_role", async () => {
    await db.query("INSERT INTO public.session (sid, sess, expire) VALUES ($1, $2, now() + interval '1 day'), ($3, $4, now() + interval '1 day')",
      [KEY.LIVE, JSON.stringify({ v: 1, enc: "synthetic", user: { id: U.LIVE } }), KEY.FOREIGN, JSON.stringify({ v: 1, enc: "synthetic", user: { id: 99899 } })]);
    await installation("live", { user: U.LIVE, sessionRef: KEY.LIVE, confirmed: false, lastSeenMinutesAgo: 5 });
    await installation("gone", { user: U.GONE, sessionRef: KEY.GONE, confirmed: false, lastSeenMinutesAgo: 5 });
    await installation("young", { user: U.YOUNG, sessionRef: KEY.GONE, confirmed: false, lastSeenMinutesAgo: 0 });
    await installation("foreign", { user: U.FOREIGN, sessionRef: KEY.FOREIGN, confirmed: false, lastSeenMinutesAgo: 5 });
    await installation("nolabel", { user: U.NOLABEL, sessionRef: null, confirmed: false, lastSeenMinutesAgo: 5 });
    await installation("confirmed", { user: U.CONFIRMED, sessionRef: KEY.GONE, confirmed: true, lastSeenMinutesAgo: 5 });
    await installation("unattached", { user: null, sessionRef: null, confirmed: false, lastSeenMinutesAgo: 5 });
    await db.query("BEGIN");
    await db.query("SET LOCAL ROLE service_role");
    const settled = (await one("SELECT public.push_settle_unconfirmed_bindings_v1(120, 200) r")).r;
    const again = (await one("SELECT public.push_settle_unconfirmed_bindings_v1(120, 200) r")).r;
    await db.query("COMMIT");
    const rows = Object.fromEntries(await Promise.all(["live", "gone", "young", "foreign", "nolabel", "confirmed", "unattached", "old"].map(async (k) => [k, await rowOf(k)])));
    assert.deepEqual(settled, { confirmed: 1, detached: 3 });
    assert.deepEqual(again, { confirmed: 0, detached: 0 }, "idempotent");
    assert.deepEqual(rows.live, { user_id: String(U.LIVE), attachment_revision: "3", detached_reason: null, confirmed: true });
    for (const k of ["gone", "foreign", "nolabel"]) {
      assert.deepEqual(rows[k], { user_id: null, attachment_revision: "4", detached_reason: "binding_unconfirmed", confirmed: false }, k);
    }
    assert.deepEqual(rows.young, { user_id: String(U.YOUNG), attachment_revision: "3", detached_reason: null, confirmed: false }, "too young: its writer may still be confirming it");
    assert.deepEqual(rows.confirmed, { user_id: String(U.CONFIRMED), attachment_revision: "3", detached_reason: null, confirmed: true }, "a confirmed binding with an ended session stays (r5)");
    assert.equal(rows.unattached.user_id, null);
    assert.equal(rows.old.user_id, String(U.OLD), "a binding from before the migration is untouched");
    let anonRefused = false;
    await db.query("BEGIN");
    try { await db.query("SET LOCAL ROLE anon"); await db.query("SELECT public.push_settle_unconfirmed_bindings_v1(120, 200)"); } catch (error) { anonRefused = /permission denied/.test(error.message); }
    await db.query("ROLLBACK");
    assert.equal(anonRefused, true, "anon cannot run it");
    return { settled, again, rows, anonRefused };
  });

  await step("rollback_restores_production_table", async () => {
    psql(sqlText(ROLLBACK));
    const after = await catalog();
    assert.deepEqual({ fn: after.fn_md5, def: after.column_default, index: after.index_def }, { fn: null, def: null, index: null });
    assert.deepEqual(await columns("push_installations"), PRODUCTION_COLUMNS.push_installations, "the table is production's again");
    psql(sqlText(ROLLBACK));
    return { rolledBack: true, rollbackIdempotent: true };
  });

  await step("reapply_after_rollback", async () => {
    psql(sqlText(MIGRATION));
    const again = await catalog();
    assert.equal(again.fn_md5, first.fn_md5);
    assert.equal(again.column_default, "now()");
    return { fnMd5: again.fn_md5 };
  });
  receipt.result = "PASS";
} catch (error) {
  receipt.result = "FAIL";
  receipt.error = String(error?.message || error).slice(0, 800);
  console.error(JSON.stringify({ result: "FAIL", error: receipt.error }));
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => {});
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  receipt.totalMs = Date.parse(receipt.finishedAt) - Date.parse(receipt.at);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, receipt: OUT }));
  process.exit(process.exitCode || 0);
}
