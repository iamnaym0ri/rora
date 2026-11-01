// PLATFORM-SWEEP release 2.2 (release 2 tools/verify-mig.mjs retargeted: R2.2 export, 22..25 extras): post-apply verification of one migration (READ ONLY; names, booleans, md5s and counts only).
//   node verify-mig.mjs <NN> [--expect-absent]
// The expected catalog is derived from the migration file itself (R's export): every top-level CREATE TABLE / INDEX /
// TRIGGER / FUNCTION, ENABLE ROW LEVEL SECURITY, ADD COLUMN, DROP FUNCTION and GRANT/REVOKE, applied in file order
// (statements inside DO / function bodies are not parsed; extra checks per migration cover those). Then the
// migration's own extra checks and its D-066 reads (SET LOCAL ROLE service_role, or the worker role for 20), all in one
// REPEATABLE READ READ ONLY transaction that is rolled back. Always the privileged connection (role switching needs it).
// --expect-absent: before applying, assert that none of the file's new tables/indexes/triggers/functions exists yet.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release22/src/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

const NN = process.argv[2];
const ABSENT = process.argv.includes("--expect-absent");
const DIR = "/home/iamnaym0ri/rora-ps-release22/src/backend-logic/scripts/sql";
const file = fs.readdirSync(DIR).find((f) => new RegExp(`^PLATFORM_SWEEP_2026-11-01_${NN}_.*(?<!rollback)\\.sql$`).test(f));
if (!file) throw new Error(`no migration ${NN}`);
const sql = fs.readFileSync(`${DIR}/${file}`, "utf8");

// --- top-level statement split (strings, quoted identifiers, dollar quotes, comments) ---
function statements(text) {
  const out = []; let cur = ""; let i = 0;
  while (i < text.length) {
    const c = text[i], n = text[i + 1];
    if (c === "-" && n === "-") { const j = text.indexOf("\n", i); i = j < 0 ? text.length : j; cur += " "; continue; }
    if (c === "/" && n === "*") { const j = text.indexOf("*/", i + 2); i = j < 0 ? text.length : j + 2; cur += " "; continue; }
    if (c === "'") { const j = text.indexOf("'", i + 1); cur += text.slice(i, j + 1); i = j + 1; continue; }
    if (c === '"') { const j = text.indexOf('"', i + 1); cur += text.slice(i, j + 1); i = j + 1; continue; }
    if (c === "$") { const m = /^\$[A-Za-z_]*\$/.exec(text.slice(i)); if (m) { const j = text.indexOf(m[0], i + m[0].length); cur += "$BODY$"; i = j + m[0].length; continue; } }
    if (c === ";") { if (cur.trim()) out.push(cur.replace(/\s+/g, " ").trim()); cur = ""; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.replace(/\s+/g, " ").trim());
  return out;
}
const splitTop = (s) => { const parts = []; let d = 0, cur = ""; for (const ch of s) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { parts.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) parts.push(cur.trim()); return parts; };
const qual = (o) => (o.includes(".") ? o : `public.${o}`);
const PRIVS = { table: ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"], function: ["EXECUTE"], sequence: ["USAGE", "SELECT", "UPDATE"], schema: ["USAGE", "CREATE"] };

const exp = { tables: [], rls: [], indexes: [], triggers: [], functions: [], dropped: [], columns: [], grants: new Map(), unparsed: [] };
for (const st of statements(sql)) {
  let m;
  if ((m = /^CREATE TABLE (?:IF NOT EXISTS )?([\w.]+)/i.exec(st))) exp.tables.push(qual(m[1]));
  else if ((m = /^ALTER TABLE (?:ONLY )?([\w.]+) ENABLE ROW LEVEL SECURITY$/i.exec(st))) exp.rls.push(qual(m[1]));
  else if ((m = /^CREATE (?:UNIQUE )?INDEX (?:IF NOT EXISTS )?(\w+) ON (?:ONLY )?([\w.]+)/i.exec(st))) exp.indexes.push({ name: m[1], table: qual(m[2]) });
  else if ((m = /^CREATE (?:OR REPLACE )?TRIGGER (\w+) (?:BEFORE|AFTER|INSTEAD OF) .*? ON ([\w.]+)/i.exec(st))) exp.triggers.push({ name: m[1], table: qual(m[2]) });
  else if ((m = /^CREATE (?:OR REPLACE )?FUNCTION ([\w.]+)\s*\(/i.exec(st))) { if (!/^pg_temp\./i.test(m[1])) exp.functions.push(qual(m[1])); }
  else if ((m = /^DROP FUNCTION (?:IF EXISTS )?([\w.]+\(.*\))$/i.exec(st))) { if (!/^pg_temp\./i.test(m[1])) exp.dropped.push(qual(m[1])); }
  else if ((m = /^ALTER TABLE (?:ONLY )?([\w.]+) (ADD COLUMN .*)$/i.exec(st))) { for (const a of splitTop(m[2])) { const c = /^ADD COLUMN (?:IF NOT EXISTS )?(\w+)/i.exec(a); if (c) exp.columns.push({ table: qual(m[1]), column: c[1] }); } }
  else if ((m = /^(GRANT|REVOKE) (.+?) ON (TABLE |FUNCTION |SEQUENCE |SCHEMA |ALL FUNCTIONS IN SCHEMA )?(.+) (TO|FROM) ([\w, ]+?)(?: CASCADE| RESTRICT| WITH GRANT OPTION)?$/i.exec(st))) {
    const grant = m[1].toUpperCase() === "GRANT";
    const kw = (m[3] || "").trim().toUpperCase();
    const kind = kw === "FUNCTION" ? "function" : kw === "SEQUENCE" ? "sequence" : kw === "SCHEMA" ? "schema" : kw === "ALL FUNCTIONS IN SCHEMA" ? "allfunctions" : "table";
    const privText = m[2].trim().toUpperCase();
    if (/\(/.test(privText)) { exp.unparsed.push(st.slice(0, 160)); continue; }
    const pk = kind === "allfunctions" ? "function" : kind;
    const privs = /^ALL( PRIVILEGES)?$/.test(privText) ? PRIVS[pk] : privText.split(",").map((p) => p.trim());
    const objs = splitTop(m[4]).map((o) => (kind === "schema" ? o : qual(o.replace(/\s*\(\s*/, "(").replace(/\s*,\s*/g, ","))));
    const roles = m[6].split(",").map((r) => r.trim().toLowerCase());
    for (const o of objs) for (const r of roles) for (const p of privs) exp.grants.set(`${kind}|${o}|${r}|${p}`, grant);
  } else if (/^(GRANT|REVOKE|ALTER|CREATE|DROP)\b/i.test(st) && !/^DROP TRIGGER IF EXISTS/i.test(st) && !/^ALTER TABLE .* VALIDATE CONSTRAINT/i.test(st)) exp.unparsed.push(st.slice(0, 160));
}

// --- extra checks and D-066 reads per migration (release-proposal-2-2.md §3.3) ---
// tgtype bits: 1 ROW, 2 BEFORE, 4 INSERT, 8 DELETE, 16 UPDATE.
const tg = (name, table, type) => `SELECT tgtype::int t, tgenabled e, tgfoid::regproc::text f FROM pg_trigger WHERE tgname='${name}' AND tgrelid='${table}'::regclass AND NOT tgisinternal`;
const definer = (sig) => `SELECT prosecdef d, proconfig c FROM pg_proc WHERE oid = to_regprocedure('${sig}')`;
const execGrantees = (sig) => `SELECT coalesce(array_agg(DISTINCT coalesce(g.rolname::text,'PUBLIC') ORDER BY coalesce(g.rolname::text,'PUBLIC')) FILTER (WHERE a.privilege_type='EXECUTE'), '{}'::text[]) AS r FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles g ON g.oid = a.grantee WHERE p.oid = to_regprocedure('${sig}')`;
const tablePrivs = (role, table) => `SELECT array_agg(p ORDER BY p) FILTER (WHERE has_table_privilege('${role}', '${table}', p)) AS r FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p`;
const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b);
const EXTRA = {
  "22": async (t) => {
    for (const x of ["verse_chat_operation_receipts", "verse_chat_operation_tombstones"]) {
      await t.ro(`service_role holds exactly SELECT, DELETE on ${x}`, tablePrivs("service_role", `public.${x}`), (r) => same(r.rows[0].r, ["DELETE", "SELECT"]));
      for (const role of ["anon", "authenticated"]) await t.ro(`${role} holds nothing on ${x}`, tablePrivs(role, `public.${x}`), (r) => r.rows[0].r === null);
      await t.svc(`D-066 service_role: SELECT count(*) FROM ${x} = 0`, `SELECT count(*)::int n FROM public.${x}`, (r) => r.rows[0].n === 0);
      for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: SELECT on ${x} -> 42501`, `SELECT 1 FROM public.${x} LIMIT 0`);
    }
    await t.ro("verse_chat_messages: client_operation_id uuid, client_request_hash text, replaces_message_id uuid; all nullable, no default",
      `SELECT array_agg(attname || ':' || format_type(atttypid, atttypmod) || ':' || (NOT attnotnull)::text || ':' || atthasdef::text ORDER BY attname) v FROM pg_attribute WHERE attrelid='public.verse_chat_messages'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','replaces_message_id')`,
      (r) => same(r.rows[0].v, ["client_operation_id:uuid:true:false", "client_request_hash:text:true:false", "replaces_message_id:uuid:true:false"]));
    await t.ro("a_verse_chat_operation_guard: BEFORE INSERT FOR EACH ROW, enabled, verse_chat_operation_guard_v1", tg("a_verse_chat_operation_guard", "public.verse_chat_messages"), (r) => r.rows.length === 1 && r.rows[0].t === 7 && r.rows[0].e === "O" && r.rows[0].f === "verse_chat_operation_guard_v1");
    await t.ro("record_verse_chat_operation: AFTER INSERT FOR EACH ROW, enabled, record_verse_chat_operation_v1", tg("record_verse_chat_operation", "public.verse_chat_messages"), (r) => r.rows.length === 1 && r.rows[0].t === 5 && r.rows[0].e === "O" && r.rows[0].f === "record_verse_chat_operation_v1");
    for (const s of ["public.verse_chat_operation_guard_v1()", "public.record_verse_chat_operation_v1()", "public.cancel_verse_chat_operation_v1(bigint,uuid,text)"])
      await t.ro(`${s}: SECURITY DEFINER, search_path pinned`, definer(s), (r) => r.rows[0]?.d === true && (r.rows[0].c || []).some((c) => c.startsWith("search_path=")));
    await t.ro("cancel_verse_chat_operation_v1 EXECUTE: postgres (owner) and service_role only", execGrantees("public.cancel_verse_chat_operation_v1(bigint,uuid,text)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
    await t.ro("BEFORE INSERT row triggers on verse_chat_messages in firing order (informational)", "SELECT array_agg(tgname ORDER BY tgname COLLATE \"C\") v FROM pg_trigger WHERE tgrelid='public.verse_chat_messages'::regclass AND NOT tgisinternal AND tgtype & 7 = 7", () => true, true);
    await t.ro("verse_chat_messages rows with an operation value = 0", "SELECT count(*)::int n FROM public.verse_chat_messages WHERE client_operation_id IS NOT NULL OR client_request_hash IS NOT NULL OR replaces_message_id IS NOT NULL", (r) => r.rows[0].n === 0);
  },
  "23": async (t) => {
    await t.ro("service_role holds exactly SELECT, DELETE on media_prescreen_jobs", tablePrivs("service_role", "public.media_prescreen_jobs"), (r) => same(r.rows[0].r, ["DELETE", "SELECT"]));
    for (const role of ["anon", "authenticated", "rora_media_worker"]) await t.ro(`${role} holds nothing on media_prescreen_jobs`, tablePrivs(role, "public.media_prescreen_jobs"), (r) => r.rows[0].r === null);
    await t.ro("surface CHECK lists exactly message_stage and channel_hub (refuses showcase_work)", "SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='public.media_prescreen_jobs'::regclass AND conname='media_prescreen_jobs_surface_check'",
      (r) => r.rows.length === 1 && /'message_stage'/.test(r.rows[0].d) && /'channel_hub'/.test(r.rows[0].d) && !/showcase/.test(r.rows[0].d) && (r.rows[0].d.match(/'::text/g) || []).length === 2);
    await t.ro("enqueue_media_prescreen_v1 EXECUTE: postgres and service_role only", execGrantees("public.enqueue_media_prescreen_v1(bigint,text,text,text,text,text,text,timestamptz)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
    for (const s of ["public.claim_media_prescreen_v1(text,integer,text[])", "public.finish_media_prescreen_v1(bigint,text,text,text)"])
      await t.ro(`${s.split("(")[0]} EXECUTE: postgres, rora_media_worker, service_role only`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres", "rora_media_worker", "service_role"]));
    for (const s of ["public.enqueue_media_prescreen_v1(bigint,text,text,text,text,text,text,timestamptz)", "public.claim_media_prescreen_v1(text,integer,text[])", "public.finish_media_prescreen_v1(bigint,text,text,text)"])
      await t.ro(`${s.split("(")[0]}: SECURITY DEFINER, search_path pinned`, definer(s), (r) => r.rows[0]?.d === true && (r.rows[0].c || []).some((c) => c.startsWith("search_path=")));
    await t.svc("D-066 service_role: SELECT count(*) FROM media_prescreen_jobs = 0", "SELECT count(*)::int n FROM public.media_prescreen_jobs", (r) => r.rows[0].n === 0);
    for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: SELECT on media_prescreen_jobs -> 42501`, "SELECT 1 FROM public.media_prescreen_jobs LIMIT 0");
  },
  "24": async (t) => {
    const T5 = ["media_recheck_control", "media_recheck_mode_log", "media_recheck_items", "media_object_withholds", "media_object_withhold_events"];
    for (const x of T5) for (const role of ["anon", "authenticated", "service_role", "rora_media_worker"]) await t.ro(`${role} holds nothing on ${x}`, tablePrivs(role, `public.${x}`), (r) => r.rows[0].r === null);
    await t.ro("media_recheck_control: one row, mode off, cycle 0, batch 4, interval 7 days", "SELECT count(*)::int n, min(mode) m, min(cycle) c, min(batch_size) b, min(min_cycle_interval::text) i FROM public.media_recheck_control",
      (r) => r.rows[0].n === 1 && r.rows[0].m === "off" && r.rows[0].c === 0 && r.rows[0].b === 4 && r.rows[0].i === "7 days");
    for (const x of ["media_recheck_mode_log", "media_recheck_items", "media_object_withholds", "media_object_withhold_events"]) await t.ro(`${x}: 0 rows`, `SELECT count(*)::int n FROM public.${x}`, (r) => r.rows[0].n === 0);
    for (const s of ["public.media_object_withholds_v1()", "public.media_recheck_tick_v1(text[],text)", "public.finish_media_recheck_v1(text,text,text,integer,text,text)", "public.request_media_recheck_v1(text,text)", "public.media_recheck_status_v1()"])
      await t.ro(`${s.split("(")[0]} EXECUTE: postgres and service_role only`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
    for (const s of ["public.set_media_recheck_mode_v1(text,text,integer,interval)", "public.release_media_withhold_v1(text,text,text)"])
      await t.ro(`${s.split("(")[0]} EXECUTE: the owner postgres only (no API role)`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres"]));
    await t.ro("media_object_withhold_events_append_only: BEFORE UPDATE OR DELETE FOR EACH ROW, enabled", tg("media_object_withhold_events_append_only", "public.media_object_withhold_events"), (r) => r.rows.length === 1 && r.rows[0].t === 27 && r.rows[0].e === "O");
    await t.svc("D-066 service_role: media_object_withholds_v1() = {contract media-withholds-v1, complete true, count 0, items []}", "SELECT public.media_object_withholds_v1() AS v",
      (r) => { const v = r.rows[0].v; return v.contract === "media-withholds-v1" && v.complete === true && v.count === 0 && Array.isArray(v.items) && v.items.length === 0 && Object.keys(v).length === 4; });
    await t.svc("D-066 service_role: media_recheck_status_v1() mode off, cycle 0, inventory 0", "SELECT public.media_recheck_status_v1() AS v", (r) => r.rows[0].v.mode === "off" && r.rows[0].v.cycle === 0 && r.rows[0].v.inventory === 0);
    for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: media_object_withholds_v1() -> 42501`, "SELECT public.media_object_withholds_v1()");
  },
  "25": async (t) => {
    await t.ro("service_role holds exactly SELECT on channel_hub_send_receipt_tombstones", tablePrivs("service_role", "public.channel_hub_send_receipt_tombstones"), (r) => same(r.rows[0].r, ["SELECT"]));
    for (const role of ["anon", "authenticated"]) await t.ro(`${role} holds nothing on channel_hub_send_receipt_tombstones`, tablePrivs(role, "public.channel_hub_send_receipt_tombstones"), (r) => r.rows[0].r === null);
    await t.ro("channel_hub_send_receipt_tombstone: BEFORE DELETE FOR EACH ROW, enabled, channel_hub_receipt_tombstone_v1", tg("channel_hub_send_receipt_tombstone", "public.channel_hub_send_receipts"), (r) => r.rows.length === 1 && r.rows[0].t === 11 && r.rows[0].e === "O" && r.rows[0].f === "channel_hub_receipt_tombstone_v1");
    await t.ro("channel_hub_send_receipt_tombstone_guard: BEFORE INSERT FOR EACH ROW, enabled, channel_hub_receipt_tombstone_guard_v1", tg("channel_hub_send_receipt_tombstone_guard", "public.channel_hub_send_receipts"), (r) => r.rows.length === 1 && r.rows[0].t === 7 && r.rows[0].e === "O" && r.rows[0].f === "channel_hub_receipt_tombstone_guard_v1");
    for (const s of ["public.channel_hub_receipt_lock_v1(bigint,bigint,uuid)", "public.channel_hub_receipt_tombstone_v1()", "public.channel_hub_receipt_tombstone_guard_v1()"])
      await t.ro(`${s.split("(")[0]} EXECUTE: the owner postgres only (no API role)`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres"]));
    await t.svc("D-066 service_role: SELECT count(*) FROM channel_hub_send_receipt_tombstones = 0", "SELECT count(*)::int n FROM public.channel_hub_send_receipt_tombstones", (r) => r.rows[0].n === 0);
    for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: SELECT on channel_hub_send_receipt_tombstones -> 42501`, "SELECT 1 FROM public.channel_hub_send_receipt_tombstones LIMIT 0");
  },
};

const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const client = new pg.Client({ connectionString: env.DATABASE_URL, application_name: "rora-release22-verify", statement_timeout: 30000 });
const checks = [];
const ok = (name, pass, detail) => checks.push({ name, pass: !!pass, ...(pass ? {} : { detail }) });
await client.connect();
let readOnly, startedAt;
try {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  readOnly = (await client.query("SHOW transaction_read_only")).rows[0].transaction_read_only;
  if (readOnly !== "on") throw new Error("not read-only; refusing");
  startedAt = (await client.query("SELECT clock_timestamp() t")).rows[0].t;
  const q = async (text, params = []) => { await client.query("SAVEPOINT v"); try { const r = await client.query(text, params); await client.query("RELEASE SAVEPOINT v"); return { ok: true, rows: r.rows }; } catch (e) { await client.query("ROLLBACK TO SAVEPOINT v"); return { ok: false, code: e.code, message: String(e.message).slice(0, 200) }; } };
  const one = async (text, params) => { const r = await q(text, params); if (!r.ok) throw new Error(`${r.code} ${r.message}`); return r.rows; };
  const t = {
    ro: async (name, text, pred, info) => { const r = await q(text); ok(name, r.ok && pred(r), r.ok ? r.rows.slice(0, 3) : r); if (info && r.ok) checks.at(-1).info = r.rows; },
    asDenied: async (role, name, text) => { await client.query("SAVEPOINT r"); try { await client.query(`SET LOCAL ROLE ${role}`); const r = await q(text); ok(name, !r.ok && r.code === "42501", r.ok ? { rows: r.rows.length } : { code: r.code }); } finally { await client.query("ROLLBACK TO SAVEPOINT r"); } },
    as: async (role, name, text, pred) => { await client.query("SAVEPOINT r"); try { await client.query(`SET LOCAL ROLE ${role}`); const r = await q(text); ok(name, r.ok && pred(r), r.ok ? r.rows.slice(0, 3) : r); } catch (e) { ok(name, false, { setRole: e.code, message: String(e.message).slice(0, 120) }); } finally { await client.query("ROLLBACK TO SAVEPOINT r"); } },
    svc: async (name, text, pred) => t.as("service_role", name, text, pred),
    svcDenied: async (name, text) => { await client.query("SAVEPOINT r"); try { await client.query("SET LOCAL ROLE service_role"); const r = await q(text); ok(name, !r.ok && r.code === "42501", r.ok ? { rows: r.rows.length } : { code: r.code }); } finally { await client.query("ROLLBACK TO SAVEPOINT r"); } },
  };
  if (ABSENT) {
    for (const x of exp.tables) { const r = await one("SELECT to_regclass($1) IS NULL AS a", [x]); ok(`before: table ${x} absent`, r[0].a); }
    for (const x of exp.indexes) { const r = await one("SELECT to_regclass($1) IS NULL AS a", [x.table.split(".")[0] + "." + x.name]); ok(`before: index ${x.name} absent`, r[0].a); }
    for (const x of exp.triggers) { const r = await one("SELECT count(*)::int n FROM pg_trigger WHERE tgname=$1 AND tgrelid=to_regclass($2) AND NOT tgisinternal", [x.name, x.table]); ok(`before: trigger ${x.name} on ${x.table} absent`, r[0].n === 0); }
    for (const x of exp.columns) { const r = await one("SELECT count(*)::int n FROM pg_attribute WHERE attrelid=to_regclass($1) AND attname=$2 AND NOT attisdropped", [x.table, x.column]); ok(`before: column ${x.table}.${x.column} absent`, r[0].n === 0); }
    for (const f of new Set(exp.functions)) { const r = await one("SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname||'.'||p.proname=$1", [f]); ok(`before: function ${f}: ${r[0].n} existing definition(s) (informational: CREATE OR REPLACE)`, true); }
  } else {
    for (const x of exp.tables) { const r = await one("SELECT to_regclass($1) IS NOT NULL AS e", [x]); ok(`table ${x} exists`, r[0].e); }
    for (const x of exp.rls) { const r = await one("SELECT relrowsecurity v FROM pg_class WHERE oid=to_regclass($1)", [x]); ok(`table ${x}: RLS on`, r[0]?.v === true); }
    for (const x of exp.indexes) { const r = await one("SELECT (SELECT indrelid FROM pg_index WHERE indexrelid=to_regclass($1)) = to_regclass($2) AS e", [x.table.split(".")[0] + "." + x.name, x.table]); ok(`index ${x.name} on ${x.table}`, r[0].e === true); }
    for (const x of exp.triggers) { const r = await one("SELECT tgenabled FROM pg_trigger WHERE tgname=$1 AND tgrelid=to_regclass($2) AND NOT tgisinternal", [x.name, x.table]); ok(`trigger ${x.name} on ${x.table}, enabled`, r.length === 1 && r[0].tgenabled === "O", r); }
    for (const x of exp.columns) { const r = await one("SELECT count(*)::int n FROM pg_attribute WHERE attrelid=to_regclass($1) AND attname=$2 AND NOT attisdropped", [x.table, x.column]); ok(`column ${x.table}.${x.column} exists`, r[0].n === 1); }
    for (const f of new Set(exp.functions)) { const r = await one("SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname||'.'||p.proname=$1", [f]); ok(`function ${f} exists`, r[0].n >= 1, r); }
    const granted = new Set([...exp.grants.keys()].map((k) => k.split("|")[1]));
    for (const d of exp.dropped) {
      const norm = d.replace(/\s*\(\s*/, "(").replace(/\s*,\s*/g, ",");
      if (granted.has(norm)) continue; // dropped and re-created with the same signature in this file
      const r = await one("SELECT to_regprocedure($1) IS NULL AS g", [d]); ok(`dropped ${d} is gone`, r[0].g);
    }
    for (const [k, want] of exp.grants) {
      const [kind, obj, role, priv] = k.split("|");
      let targets = [obj];
      if (kind === "allfunctions") targets = (await one("SELECT p.oid::regprocedure::text s FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=$1", [obj])).map((x) => x.s);
      for (const tg of targets) {
        const fn = kind === "table" ? "has_table_privilege" : kind === "sequence" ? "has_sequence_privilege" : kind === "schema" ? "has_schema_privilege" : "has_function_privilege";
        const r = await q(`SELECT ${fn}($1, $2, $3) AS v`, [role, tg, priv]);
        ok(`${role} ${want ? "has" : "lacks"} ${priv} on ${kind === "allfunctions" ? "function" : kind} ${tg}`, r.ok && r.rows[0].v === want, r.ok ? r.rows[0] : r);
      }
    }
    await EXTRA[NN]?.(t);
  }
} finally {
  await client.query("ROLLBACK").catch(() => {});
  await client.end().catch(() => {});
}
const res = { migration: NN, file, mode: ABSENT ? "before" : (process.env.VERIFY_LABEL || "after"), readOnly, startedAt, parsed: { tables: exp.tables.length, rls: exp.rls.length, indexes: exp.indexes.length, triggers: exp.triggers.length, functions: new Set(exp.functions).size, dropped: exp.dropped.length, columns: exp.columns.length, grants: exp.grants.size }, unparsed: exp.unparsed, passed: checks.filter((c) => c.pass).length, failed: checks.filter((c) => !c.pass).length, checks };
fs.mkdirSync("/home/iamnaym0ri/rora-ps-release22/apply", { recursive: true });
fs.writeFileSync(`/home/iamnaym0ri/rora-ps-release22/apply/verify-${NN}-${res.mode}.json`, JSON.stringify(res, null, 1) + "\n");
for (const c of checks) if (!c.pass || process.env.VERBOSE) console.log(c.pass ? "PASS" : "FAIL", c.name, c.pass ? "" : JSON.stringify(c.detail));
console.log(`== ${NN} ${res.mode}: ${res.passed} passed, ${res.failed} failed; parsed ${JSON.stringify(res.parsed)}; unparsed ${exp.unparsed.length}${exp.unparsed.length ? ": " + JSON.stringify(exp.unparsed) : ""} (readOnly ${readOnly})`);
process.exitCode = res.failed ? 1 : 0;
