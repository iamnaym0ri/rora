// Phase 8B round 3, S2: apply the rehearsed media byte-authority closure to production.
// Authorized by the round 3 brief (S2: fix confirmed gaps; rehearsed migrations).
// Prints catalog facts, md5s, counts and timings only.
//   node --env-file=<backend .env> applyR3MediaClosure.mjs --repo=<worktree> --ref=<commit> --evidence=<dir> [--dry-run]
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/package.json");
const pg = require("pg");
const { createClient } = require("@supabase/supabase-js");

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)]; }));
const FILE = "backend-logic/scripts/sql/TRACK_B_2026-10-03_media_byte_authority_closure.sql";
const ROLLBACK = "backend-logic/scripts/sql/TRACK_B_2026-10-03_media_byte_authority_closure.rollback.sql";
const FUNCTIONS = ["media_verse_is_available_v1", "authorize_owned_media_v4", "media_authority_change_v2", "media_cache_runtime_missing_v1"];
const BEFORE = { media_verse_is_available_v1: "11a92b2bc588ac3c9a83f765cbe704aa", authorize_owned_media_v4: "730ec4a9c0a95dfe862726f4000b6b17", media_authority_change_v2: "6f2dffae4027165d4d62fbe8f668b7b5", media_cache_runtime_missing_v1: "b67d890b8146ea3ca29718c10bd2d2f0" };
const AFTER = { media_verse_is_available_v1: "a2dd7cfe64b00fb92383e5a4e61b7c67", authorize_owned_media_v4: "0d7af67adec30da54e3951c61651b310", media_authority_change_v2: "f53600c68fe32a0cd9070a7630e4ef91", media_cache_runtime_missing_v1: "e243569eaaa4d2d6d6ff8f522afb5afc" };
const VIEWERS = [null, 28, 30, 54, 78];
const out = (o) => console.log(JSON.stringify(o));
const receipt = { at: new Date().toISOString(), ref: opts.ref, steps: [] };
const step = (name, data = {}) => { receipt.steps.push({ name, at: new Date().toISOString(), ...data }); out({ step: name, ...data }); };
const md5 = (s) => (s == null ? null : crypto.createHash("md5").update(s).digest("hex"));
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

const read = (file) => {
  const committed = execFileSync("git", ["-C", opts.repo, "show", `${opts.ref}:${file}`], { encoding: "utf8" });
  if (committed !== fs.readFileSync(`${opts.repo}/${file}`, "utf8")) throw new Error(`${file} differs from ${opts.ref}`);
  return committed;
};
const sql = read(FILE);
const rollbackSql = read(ROLLBACK);
step("files", { migration: { file: FILE, sha256: sha256(sql) }, rollback: { file: ROLLBACK, sha256: sha256(rollbackSql) } });

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_r3_media_closure" });
await db.connect();
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const defs = async () => Object.fromEntries(await Promise.all(FUNCTIONS.map(async (name) => [name,
  (await one("select pg_get_functiondef(p.oid) d from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1", [name]))?.d ?? null])));
const containmentTriggers = async () => (await db.query(`select t.tgname, t.tgenabled, p.proname from pg_trigger t join pg_proc p on p.oid=t.tgfoid
  where t.tgrelid='public.verse_platform_containment'::regclass and not t.tgisinternal`)).rows;
const readiness = async () => one("select media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing");
// Who may fetch each live object, for anonymous and four controlled/owner viewers. Read only.
async function authorityMatrix() {
  await db.query("begin transaction read only");
  try {
    const rows = (await db.query(`select o.id::text id,
        exists(select 1 from authorize_owned_media_v4(o.id, null)) a0,
        exists(select 1 from authorize_owned_media_v4(o.id, 28)) a28,
        exists(select 1 from authorize_owned_media_v4(o.id, 30)) a30,
        exists(select 1 from authorize_owned_media_v4(o.id, 54)) a54,
        exists(select 1 from authorize_owned_media_v4(o.id, 78)) a78
      from owned_media_objects o where o.deleted_at is null order by o.id`)).rows;
    return rows;
  } finally { await db.query("rollback"); }
}
const summarize = (rows) => Object.fromEntries(["a0", "a28", "a30", "a54", "a78"].map((k) => [k, rows.filter((r) => r[k]).length]));

try {
  // ── Recovery point: the exact current definitions must be what the rollback restores ──
  const before = await defs();
  const beforeMd5 = Object.fromEntries(Object.entries(before).map(([k, v]) => [k, md5(v)]));
  fs.writeFileSync(`${opts.evidence}/media-closure-production-backup.json`, JSON.stringify({ at: new Date().toISOString(), functions: before, containmentTriggers: await containmentTriggers() }, null, 1));
  const matches = Object.entries(BEFORE).every(([k, v]) => beforeMd5[k] === v);
  step("recovery_point", { md5: beforeMd5, equalsRollbackFile: matches, containmentTriggers: (await containmentTriggers()).length, helperExists: Boolean((await one("select to_regprocedure('public.media_jsonb_truthy_v1(jsonb)') r")).r) });
  if (!matches) throw new Error("production definitions differ from the rehearsed rollback material; refusing");

  // ── Preflight ──
  const pre = await one(`select current_user, pg_is_in_recovery() replica,
    (select count(*)::int from pg_stat_activity where state <> 'idle' and xact_start < now() - interval '1 minute' and backend_type = 'client backend') long_xacts,
    (select row_to_json(q) from (select generation, processed_generation, last_error_code from media_cache_invalidation where scope='media') q) queue`);
  step("preflight", { ...pre, readiness: await readiness() });
  if (pre.replica) throw new Error("preflight refused: replica");
  const matrixBefore = await authorityMatrix();
  step("authority_before", { objects: matrixBefore.length, allowed: summarize(matrixBefore) });
  if (opts["dry-run"]) { step("dry_run_stop"); process.exit(0); }

  // ── Apply (one transaction; the file refuses to commit unless media stays ready) ──
  const started = Date.now();
  await db.query(sql);
  step("applied", { ms: Date.now() - started });

  // ── Catalog ──
  const after = await defs();
  const afterMd5 = Object.fromEntries(Object.entries(after).map(([k, v]) => [k, md5(v)]));
  const grants = await one(`select has_function_privilege('service_role','public.media_jsonb_truthy_v1(jsonb)','execute') service_role,
    has_function_privilege('anon','public.media_jsonb_truthy_v1(jsonb)','execute') anon,
    has_function_privilege('authenticated','public.media_jsonb_truthy_v1(jsonb)','execute') authenticated`);
  const r = await readiness();
  step("catalog_after", { md5: afterMd5, asRehearsed: Object.entries(AFTER).every(([k, v]) => afterMd5[k] === v), containmentTriggers: await containmentTriggers(), helperGrants: grants, readiness: r });

  // ── Runtime identity (the backend's own service role through PostgREST) ──
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const ready = await supabase.rpc("media_cache_runtime_ready_v1");
  const sample = matrixBefore.find((row) => row.a0);
  const control = sample ? await supabase.rpc("authorize_owned_media_v4", { p_id: sample.id, p_viewer: null }) : null;
  step("runtime_identity", { readyViaPostgrest: ready.data ?? null, readyError: ready.error?.code ?? null, publicControlStillServed: control ? (Array.isArray(control.data) && control.data.length === 1) : "no public object", controlError: control?.error?.code ?? null });

  // ── Behaviour: nothing that is served today changes (0 rows were in a changed state) ──
  const matrixAfter = await authorityMatrix();
  const changed = matrixAfter.filter((row, i) => ["a0", "a28", "a30", "a54", "a78"].some((k) => row[k] !== matrixBefore[i]?.[k]) || row.id !== matrixBefore[i]?.id);
  step("authority_after", { objects: matrixAfter.length, allowed: summarize(matrixAfter), changedCells: changed.length });
} catch (error) {
  step("error", { message: String(error?.message || error).slice(0, 300), code: error?.code || null });
  process.exitCode = 1;
} finally {
  fs.writeFileSync(`${opts.evidence}/media-closure-production-receipt.json`, JSON.stringify(receipt, null, 1));
  await db.end();
}
