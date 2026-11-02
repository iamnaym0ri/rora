// PLATFORM-SWEEP release 2.2.2 (2.2 tools/verify-mig22.mjs retargeted: R2.2.2 export, 26/27 extras): post-apply verification of one migration (READ ONLY; names, booleans, md5s and counts only).
//   node verify-mig.mjs <NN> [--expect-absent]
// The expected catalog is derived from the migration file itself (R's export): every top-level CREATE TABLE / INDEX /
// TRIGGER / FUNCTION, ENABLE ROW LEVEL SECURITY, ADD COLUMN, DROP FUNCTION and GRANT/REVOKE, applied in file order
// (statements inside DO / function bodies are not parsed; extra checks per migration cover those). Then the
// migration's own extra checks and its D-066 reads (SET LOCAL ROLE service_role, or the worker role for 20), all in one
// REPEATABLE READ READ ONLY transaction that is rolled back. Always the privileged connection (role switching needs it).
// --expect-absent: before applying, assert that none of the file's new tables/indexes/triggers/functions exists yet.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release222/src/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

const NN = process.argv[2];
const ABSENT = process.argv.includes("--expect-absent");
const DIR = "/home/iamnaym0ri/rora-ps-release222/src/backend-logic/scripts/sql";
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

// --- extra checks and D-066 reads per migration (release-proposal-2-2-2.md §3.3) ---
// tgtype bits: 1 ROW, 2 BEFORE, 4 INSERT, 8 DELETE, 16 UPDATE.
const tg = (name, table) => `SELECT t.tgtype::int t, t.tgenabled e, t.tgfoid::regproc::text f, coalesce((SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a WHERE a.attrelid = t.tgrelid AND a.attnum = ANY (t.tgattr::int2[])), '{}') cols FROM pg_trigger t WHERE t.tgname='${name}' AND t.tgrelid='${table}'::regclass AND NOT t.tgisinternal`;
const definer = (sig) => `SELECT prosecdef d, proconfig c FROM pg_proc WHERE oid = to_regprocedure('${sig}')`;
const execGrantees = (sig) => `SELECT coalesce(array_agg(DISTINCT coalesce(g.rolname::text,'PUBLIC') ORDER BY coalesce(g.rolname::text,'PUBLIC')) FILTER (WHERE a.privilege_type='EXECUTE'), '{}'::text[]) AS r FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles g ON g.oid = a.grantee WHERE p.oid = to_regprocedure('${sig}')`;
const tablePrivs = (role, table) => `SELECT array_agg(p ORDER BY p) FILTER (WHERE has_table_privilege('${role}', '${table}', p)) AS r FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p`;
const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b);
const PINNED = ["search_path=pg_catalog, public"];
const EXTRA = {
  "26": async (t) => {
    const T = "public.composer_stage_consumers";
    for (const role of ["public", "anon", "authenticated", "service_role", "rora_media_worker"]) await t.ro(`${role} holds nothing on composer_stage_consumers`, tablePrivs(role, T), (r) => r.rows[0].r === null);
    await t.ro("composer_stage_consumers: PK (stage_id); FK stage_id -> media_upload_stages(id) ON DELETE CASCADE; parent_table CHECK (rora_posts, verse_chat_messages); parent_id CHECK length 1..64",
      `SELECT array_agg(contype::text || ':' || pg_get_constraintdef(oid) ORDER BY contype, conname) d FROM pg_constraint WHERE conrelid = '${T}'::regclass`,
      (r) => { const d = r.rows[0].d || []; return d.length === 4 && d.some((x) => x === "p:PRIMARY KEY (stage_id)") && d.some((x) => /^f:FOREIGN KEY \(stage_id\) REFERENCES media_upload_stages\(id\) ON DELETE CASCADE$/.test(x))
        && d.some((x) => /^c:CHECK .*parent_table.*'rora_posts'.*'verse_chat_messages'/.test(x)) && d.some((x) => /^c:CHECK .*length\(parent_id\) >= 1.*length\(parent_id\) <= 64/.test(x)); }, true);
    await t.ro("composer_stage_consumers: 0 rows", `SELECT count(*)::int n FROM ${T}`, (r) => r.rows[0].n === 0);
    await t.ro("composer_stage_single_parent_v1: SECURITY DEFINER, search_path = pg_catalog, public", definer("public.composer_stage_single_parent_v1()"), (r) => r.rows[0]?.d === true && same(r.rows[0].c, PINNED));
    await t.ro("composer_stage_single_parent_v1 EXECUTE: the owner postgres only (no API role)", execGrantees("public.composer_stage_single_parent_v1()"), (r) => same(r.rows[0].r, ["postgres"]));
    for (const tb of ["public.rora_posts", "public.verse_chat_messages"])
      await t.ro(`composer_stage_single_parent on ${tb}: AFTER INSERT OR UPDATE, row, enabled, composer_stage_single_parent_v1`, tg("composer_stage_single_parent", tb),
        (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "composer_stage_single_parent_v1" && r.rows[0].cols.length === 0);
    await t.svcDenied("D-066 service_role: SELECT on composer_stage_consumers -> 42501 (by design no API role reads it)", `SELECT 1 FROM ${T} LIMIT 0`);
    for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: SELECT on composer_stage_consumers -> 42501`, `SELECT 1 FROM ${T} LIMIT 0`);
  },
  "27": async (t) => {
    const FNS = ["public.reader_work_file_stage_consume_v1()", "public.reader_work_file_parent_v1(bigint)", "public.reader_work_file_settle_v1(bigint)", "public.reader_work_file_verdict_v1()", "public.reader_work_file_waiting_v1(bigint)", "public.reader_work_file_release_guard_v1()"];
    for (const s of FNS) {
      await t.ro(`${s}: SECURITY DEFINER, search_path = pg_catalog, public`, definer(s), (r) => r.rows[0]?.d === true && same(r.rows[0].c, PINNED));
      await t.ro(`${s} EXECUTE: the owner postgres only (no PUBLIC, anon, authenticated or service_role)`, execGrantees(s), (r) => same(r.rows[0].r, ["postgres"]));
    }
    await t.ro("rora_posts_reader_work_files: AFTER INSERT OR UPDATE OF metadata, row, enabled, reader_work_file_stage_consume_v1", tg("rora_posts_reader_work_files", "public.rora_posts"),
      (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_stage_consume_v1" && same(r.rows[0].cols, ["metadata"]));
    await t.ro("rora_posts_reader_work_files fires after rora_posts_publication_hold (both AFTER INSERT row triggers; name order, C collation)",
      `SELECT array_agg(tgname::text ORDER BY tgname COLLATE "C") n, array_agg(tgtype::int ORDER BY tgname COLLATE "C") t FROM pg_trigger WHERE tgrelid = 'public.rora_posts'::regclass AND NOT tgisinternal AND tgname IN ('rora_posts_publication_hold', 'rora_posts_reader_work_files')`,
      (r) => same(r.rows[0].n, ["rora_posts_publication_hold", "rora_posts_reader_work_files"]) && r.rows[0].t.every((x) => (x & 2) === 0 && (x & 4) === 4 && (x & 1) === 1), true);
    await t.ro("reader_work_file_verdict: AFTER INSERT OR UPDATE OF state, row, enabled, on media_admissions", tg("reader_work_file_verdict", "public.media_admissions"),
      (r) => r.rows.length === 1 && r.rows[0].t === 21 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_verdict_v1" && same(r.rows[0].cols, ["state"]));
    await t.ro("reader_work_file_release_guard: BEFORE UPDATE, row, enabled, on moderation_subject_state", tg("reader_work_file_release_guard", "public.moderation_subject_state"),
      (r) => r.rows.length === 1 && r.rows[0].t === 19 && r.rows[0].e === "O" && r.rows[0].f === "reader_work_file_release_guard_v1" && r.rows[0].cols.length === 0);
    await t.ro("reader_work_file_stage_closed (trigger) and reader_work_file_stage_closed_v1 absent (the rollback's closing guard; first apply)",
      "SELECT (SELECT count(*)::int FROM pg_trigger WHERE tgname = 'reader_work_file_stage_closed') + (SELECT count(*)::int FROM pg_proc WHERE proname = 'reader_work_file_stage_closed_v1') n", (r) => r.rows[0].n === 0);
    await t.ro("verse_resources with authority reader.work_file: 0 (the re-apply UPDATE touched nothing)", `SELECT count(*)::int n FROM public.verse_resources WHERE metadata @> '{"authority": "reader.work_file"}'::jsonb OR verse_id < 0`, (r) => r.rows[0].n === 0);
    await t.svc("D-066 service_role (READ ONLY) sees the 3 triggers enabled", "SELECT count(*)::int n FROM pg_trigger WHERE NOT tgisinternal AND tgenabled = 'O' AND tgname IN ('rora_posts_reader_work_files', 'reader_work_file_verdict', 'reader_work_file_release_guard')", (r) => r.rows[0].n === 3);
    for (const call of ["SELECT public.reader_work_file_waiting_v1(1)", "SELECT public.reader_work_file_parent_v1(1)", "SELECT public.reader_work_file_settle_v1(1)"])
      await t.svcDenied(`D-066 service_role: ${call} -> 42501 (no API role executes the definers)`, call);
  },
};

const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const client = new pg.Client({ connectionString: env.DATABASE_URL, application_name: "rora-release222-verify", statement_timeout: 30000 });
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
fs.mkdirSync("/home/iamnaym0ri/rora-ps-release222/apply", { recursive: true });
fs.writeFileSync(`/home/iamnaym0ri/rora-ps-release222/apply/verify-${NN}-${res.mode}.json`, JSON.stringify(res, null, 1) + "\n");
for (const c of checks) if (!c.pass || process.env.VERBOSE) console.log(c.pass ? "PASS" : "FAIL", c.name, c.pass ? "" : JSON.stringify(c.detail));
console.log(`== ${NN} ${res.mode}: ${res.passed} passed, ${res.failed} failed; parsed ${JSON.stringify(res.parsed)}; unparsed ${exp.unparsed.length}${exp.unparsed.length ? ": " + JSON.stringify(exp.unparsed) : ""} (readOnly ${readOnly})`);
process.exitCode = res.failed ? 1 : 0;
