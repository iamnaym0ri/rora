// Phase 8B round 3: apply the rehearsed "a ban hides existing content" migration to production.
// Owner decision 2026-10-03 ("yes ban policy should hide existing content"); brief: bounded fixes, rehearsed migrations.
// Prints catalog facts, md5s, counts and timings only.
//   node --env-file=<backend .env> applyR3BanContent.mjs --repo=<worktree> --ref=<commit> --evidence=<dir> [--dry-run]
import fs from "node:fs";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/package.json");
const pg = require("pg");
const { createClient } = require("@supabase/supabase-js");

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)]; }));
const FILE = "backend-logic/scripts/sql/TRACK_B_2026-10-03_ban_hides_content.sql";
const ROLLBACK = "backend-logic/scripts/sql/TRACK_B_2026-10-03_ban_hides_content.rollback.sql";
const SIGS = ["public.lifecycle_hidden_existing_subjects(text,text[])", "public.media_account_unavailable_v1(bigint)", "public.media_verse_is_available_v1(bigint)"];
const BEFORE = { [SIGS[0]]: "266564b8e73aec4e1454408dabd46182", [SIGS[1]]: "ce8d438ac29ffe5e8f0f6d938b3fedbd", [SIGS[2]]: "a2dd7cfe64b00fb92383e5a4e61b7c67" };
const AFTER = { [SIGS[0]]: "58e2d92f7704df8739cb6d7cccae163a", [SIGS[1]]: "edd9845d85bfeb1e157b791ed86ec78b", [SIGS[2]]: "59297ec0310ee92affc215388ef0277b" };
const ACCOUNT_IS_HIDDEN_MD5 = "cf7e8f77c138761f55fdcd4fb9c1ea26";
const SUBJECTS = [
  ["post", "select id::text id from rora_posts"], ["comment", "select id::text id from rora_comments"],
  ["main_dm_message", "select id::text id from main_messages"], ["verse_dm_message", "select id::text id from dm_messages"],
  ["verse_chat_message", "select id::text id from verse_chat_messages"], ["user_profile", "select id::text id from rora"],
  ["verse_profile", "select id::text id from verse_sub_accounts"], ["resource", "select id::text id from verse_resources"],
];
const out = (o) => console.log(JSON.stringify(o));
const receipt = { at: new Date().toISOString(), ref: opts.ref, steps: [] };
const step = (name, data = {}) => { receipt.steps.push({ name, at: new Date().toISOString(), ...data }); out({ step: name, ...data }); };
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

const read = (file) => {
  const committed = execFileSync("git", ["-C", opts.repo, "show", `${opts.ref}:${file}`], { encoding: "utf8" });
  if (committed !== fs.readFileSync(`${opts.repo}/${file}`, "utf8")) throw new Error(`${file} differs from ${opts.ref}`);
  return committed;
};
const sql = read(FILE);
const rollbackSql = read(ROLLBACK);
step("files", { migration: { file: FILE, sha256: sha256(sql) }, rollback: { file: ROLLBACK, sha256: sha256(rollbackSql) } });

const db = new pg.Client({ connectionString: process.env.DATABASE_URL, application_name: "rora_r3_ban_content" });
await db.connect();
const one = async (q, p = []) => (await db.query(q, p)).rows[0];
const md5s = async () => Object.fromEntries(await Promise.all(SIGS.map(async (sig) => [sig, (await one("select md5(pg_get_functiondef($1::regprocedure)) m", [sig])).m])));

// Everything readers hide today (all subject types over all production rows) and the byte matrix. Read only.
async function visibility() {
  await db.query("begin transaction read only");
  try {
    const hidden = {};
    for (const [type, idsSql] of SUBJECTS) {
      const ids = (await db.query(idsSql)).rows.map((r) => r.id);
      const rows = ids.length ? (await db.query("select subject_id from lifecycle_hidden_subjects($1,$2) order by 1", [type, ids])).rows.map((r) => r.subject_id) : [];
      hidden[type] = { total: ids.length, hidden: rows.length, digest: sha256(rows.join(",")) };
    }
    const bytes = (await db.query(`select o.id::text id,
        exists(select 1 from authorize_owned_media_v4(o.id, null)) a0, exists(select 1 from authorize_owned_media_v4(o.id, 28)) a28,
        exists(select 1 from authorize_owned_media_v4(o.id, 30)) a30, exists(select 1 from authorize_owned_media_v4(o.id, 54)) a54,
        exists(select 1 from authorize_owned_media_v4(o.id, 78)) a78
      from owned_media_objects o where o.deleted_at is null order by o.id`)).rows;
    const verses = (await db.query("select verse_id::text id, media_verse_is_available_v1(verse_id) a from verses order by verse_id")).rows;
    return { hidden, bytes, verses };
  } finally { await db.query("rollback"); }
}
const byteSummary = (rows) => Object.fromEntries(["a0", "a28", "a30", "a54", "a78"].map((k) => [k, rows.filter((r) => r[k]).length]));

try {
  const before = await md5s();
  fs.writeFileSync(`${opts.evidence}/ban-content-production-backup.json`, JSON.stringify({ at: new Date().toISOString(),
    functions: Object.fromEntries(await Promise.all(SIGS.map(async (sig) => [sig, (await one("select pg_get_functiondef($1::regprocedure) d", [sig])).d]))) }, null, 1));
  const matches = SIGS.every((s) => before[s] === BEFORE[s]);
  const pre = await one(`select current_user, pg_is_in_recovery() replica,
    (select count(*)::int from pg_stat_activity where state <> 'idle' and xact_start < now() - interval '1 minute' and backend_type = 'client backend') long_xacts,
    md5(pg_get_functiondef('public.account_is_hidden(bigint)'::regprocedure)) account_is_hidden_md5,
    to_regprocedure('public.account_is_banned_v1(bigint)') is not null banned_exists,
    (select count(*)::int from moderation_subject_state where subject_type='user_profile' and visibility_state='removed') removed_profiles,
    media_cache_runtime_ready_v1() ready`);
  step("recovery_point_and_preflight", { md5: before, equalsRollbackFile: matches, ...pre });
  if (!matches || pre.replica || pre.account_is_hidden_md5 !== ACCOUNT_IS_HIDDEN_MD5) throw new Error("preflight refused");
  const vBefore = await visibility();
  step("visibility_before", { hidden: vBefore.hidden, bytes: { objects: vBefore.bytes.length, allowed: byteSummary(vBefore.bytes) }, versesAvailable: vBefore.verses.filter((v) => v.a).length });
  if (opts["dry-run"]) { step("dry_run_stop"); process.exit(0); }

  const started = Date.now();
  await db.query(sql);
  step("applied", { ms: Date.now() - started });

  const after = await md5s();
  const grants = await one(`select has_function_privilege('service_role','public.account_content_hidden_v1(bigint)','execute') hidden_service,
    has_function_privilege('anon','public.account_content_hidden_v1(bigint)','execute') hidden_anon,
    has_function_privilege('authenticated','public.account_content_hidden_v1(bigint)','execute') hidden_authenticated,
    has_function_privilege('service_role','public.account_is_banned_v1(bigint)','execute') banned_service,
    has_function_privilege('anon','public.account_is_banned_v1(bigint)','execute') banned_anon,
    md5(pg_get_functiondef('public.account_is_hidden(bigint)'::regprocedure)) account_is_hidden_md5,
    media_cache_runtime_ready_v1() ready, media_cache_runtime_missing_v1() missing`);
  step("catalog_after", { md5: after, asRehearsed: SIGS.every((s) => after[s] === AFTER[s]), grants });

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const r28 = await supabase.rpc("account_content_hidden_v1", { p_user_id: 28 });
  const lifecycle = await supabase.rpc("lifecycle_hidden_subjects", { p_type: "user_profile", p_ids: ["28", "30", "54"] });
  step("runtime_identity", { contentHidden28: r28.data ?? null, error: r28.error?.code ?? null, lifecycleHiddenOwnerAccounts: Array.isArray(lifecycle.data) ? lifecycle.data.length : null, lifecycleError: lifecycle.error?.code ?? null });

  const vAfter = await visibility();
  const hiddenChanged = Object.keys(vAfter.hidden).filter((t) => vAfter.hidden[t].digest !== vBefore.hidden[t].digest);
  const byteCells = vAfter.bytes.reduce((n, row, i) => n + ["a0", "a28", "a30", "a54", "a78"].filter((k) => row[k] !== vBefore.bytes[i]?.[k]).length, 0);
  const versesChanged = vAfter.verses.filter((v, i) => v.a !== vBefore.verses[i]?.a).length;
  step("visibility_after", { hiddenChanged, byteCellsChanged: byteCells, versesChanged, bytes: { objects: vAfter.bytes.length, allowed: byteSummary(vAfter.bytes) } });
} catch (error) {
  step("error", { message: String(error?.message || error).slice(0, 300), code: error?.code || null });
  process.exitCode = 1;
} finally {
  fs.writeFileSync(`${opts.evidence}/ban-content-production-receipt.json`, JSON.stringify(receipt, null, 1));
  await db.end();
}
