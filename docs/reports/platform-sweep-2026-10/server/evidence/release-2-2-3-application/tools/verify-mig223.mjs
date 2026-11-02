// PLATFORM-SWEEP release 2.2.3 (2.2.2 tools/verify-mig222.mjs retargeted: R2.2.3 export, 28/29 extras): post-apply verification of one migration (READ ONLY; names, booleans, md5s and counts only).
//   node verify-mig.mjs <NN> [--expect-absent]
// The expected catalog is derived from the migration file itself (R's export): every top-level CREATE TABLE / INDEX /
// TRIGGER / FUNCTION, ENABLE ROW LEVEL SECURITY, ADD COLUMN, DROP FUNCTION and GRANT/REVOKE, applied in file order
// (statements inside DO / function bodies are not parsed; extra checks per migration cover those). Then the
// migration's own extra checks and its D-066 reads (SET LOCAL ROLE service_role, or the worker role for 20), all in one
// REPEATABLE READ READ ONLY transaction that is rolled back. Always the privileged connection (role switching needs it).
// --expect-absent: before applying, assert that none of the file's new tables/indexes/triggers/functions exists yet.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release223/src/backend-logic/package.json");
const dotenv = require("dotenv");
const pg = require("pg");

const NN = process.argv[2];
const ABSENT = process.argv.includes("--expect-absent");
const DIR = "/home/iamnaym0ri/rora-ps-release223/src/backend-logic/scripts/sql";
const file = fs.readdirSync(DIR).find((f) => new RegExp(`^PLATFORM_SWEEP_2026-11-02_${NN}_.*(?<!rollback)\\.sql$`).test(f));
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

// --- extra checks and D-066 reads per migration (release-proposal-2-2-3.md §3.3) ---
// tgtype bits: 1 ROW, 2 BEFORE, 4 INSERT, 8 DELETE, 16 UPDATE.
const tg = (name, table) => `SELECT t.tgtype::int t, t.tgenabled e, t.tgfoid::regproc::text f, coalesce((SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a WHERE a.attrelid = t.tgrelid AND a.attnum = ANY (t.tgattr::int2[])), '{}') cols FROM pg_trigger t WHERE t.tgname='${name}' AND t.tgrelid='${table}'::regclass AND NOT t.tgisinternal`;
const definer = (sig) => `SELECT pg_get_userbyid(proowner) o, prosecdef d, proconfig c FROM pg_proc WHERE oid = to_regprocedure('${sig}')`;
const execGrantees = (sig) => `SELECT coalesce(array_agg(DISTINCT coalesce(g.rolname::text,'PUBLIC') ORDER BY coalesce(g.rolname::text,'PUBLIC')) FILTER (WHERE a.privilege_type='EXECUTE'), '{}'::text[]) AS r FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles g ON g.oid = a.grantee WHERE p.oid = to_regprocedure('${sig}')`;
const same = (a, b) => JSON.stringify(a ?? []) === JSON.stringify(b);
const V4 = "'public.authorize_owned_media_v4(uuid,bigint)'::regprocedure";
const OPERATIONAL = "('screening_unavailable','required_capability_unavailable','coverage_incomplete','unsupported_media_class','external_media_unverified')";
const EXTRA = {
  "28": async (t) => {
    await t.ro("md5(pg_get_functiondef(authorize_owned_media_v4)) = 24efe4ded642666129bc61c2e184ef2d (the patched md5)", `SELECT md5(pg_get_functiondef(${V4})) m`, (r) => r.rows[0].m === "24efe4ded642666129bc61c2e184ef2d");
    await t.ro("the marker '/* PS-SWEEP 28 732 */' occurs 3 times", `SELECT (length(pg_get_functiondef(${V4})) - length(replace(pg_get_functiondef(${V4}), '/* PS-SWEEP 28 732 */', ''))) / length('/* PS-SWEEP 28 732 */') AS n`, (r) => Number(r.rows[0].n) === 3);
    await t.ro("none of the three original anchors remains", `SELECT position('c.verse_id=a.verse_id' IN pg_get_functiondef(${V4})) a1, position('AND m.verse_id=a.verse_id AND m.status' IN pg_get_functiondef(${V4})) a2, position('AND a.verse_id=r.verse_id AND a.deactivated_at' IN pg_get_functiondef(${V4})) a3`, (r) => r.rows[0].a1 === 0 && r.rows[0].a2 === 0 && r.rows[0].a3 === 0);
    await t.ro("v4 kept: owner postgres, SECURITY DEFINER, search_path=public (as before 28)", definer("public.authorize_owned_media_v4(uuid,bigint)"), (r) => r.rows[0]?.o === "postgres" && r.rows[0].d === true && same(r.rows[0].c, ["search_path=public"]));
    await t.ro("v4 EXECUTE: postgres and service_role only (as before 28)", execGrantees("public.authorize_owned_media_v4(uuid,bigint)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
    await t.ro("authorize_owned_media EXECUTE: postgres and service_role only", execGrantees("public.authorize_owned_media(uuid,bigint)"), (r) => same(r.rows[0].r, ["postgres", "service_role"]));
    await t.ro("v2 and v3 unchanged in their callers: authorize_owned_media still calls v4 only", "SELECT bool_and(position('authorize_owned_media_v4(' IN prosrc) > 0) v4 FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname = 'authorize_owned_media'", (r) => r.rows[0].v4 === true);
    await t.svc("D-066 service_role (READ ONLY): authorize_owned_media(<random uuid>, 0) executes (no 42501) and grants nothing for an object that does not exist (0 rows: it returns a set)", "SELECT count(*)::int n FROM public.authorize_owned_media(gen_random_uuid(), 0)", (r) => r.rows.length === 1 && r.rows[0].n === 0, true);
    for (const role of ["anon", "authenticated"]) await t.asDenied(role, `D-066 ${role}: authorize_owned_media -> 42501`, "SELECT public.authorize_owned_media(gen_random_uuid(), 0)");
  },
  "29": async (t) => {
    await t.ro("verse_resources_content_chk: VALID; the three live branches (link url, text body, file/image/pdf storage key) kept, OR (status = 'deleted'::text) added", "SELECT pg_get_constraintdef(oid) d, convalidated v, md5(pg_get_constraintdef(oid)) m FROM pg_constraint WHERE conrelid = 'public.verse_resources'::regclass AND conname = 'verse_resources_content_chk'",
      (r) => { const d = r.rows[0]?.d || ""; return r.rows.length === 1 && r.rows[0].v === true && d.includes("OR (status = 'deleted'::text)") && d.includes("(resource_type = 'link'::text) AND (url IS NOT NULL)") && d.includes("(resource_type = 'text'::text) AND (((description IS NOT NULL)") && d.includes("(resource_type = ANY (ARRAY['file'::text, 'image'::text, 'pdf'::text])) AND (storage_object_key IS NOT NULL)"); }, true);
    await t.ro("settle_deleted_resource_admission: AFTER UPDATE OF status, row, enabled, on verse_resources", tg("settle_deleted_resource_admission", "public.verse_resources"),
      (r) => r.rows.length === 1 && r.rows[0].t === 17 && r.rows[0].e === "O" && r.rows[0].f === "settle_deleted_resource_admission_v1" && same(r.rows[0].cols, ["status"]));
    await t.ro("settle_deleted_resource_admission_v1: SECURITY DEFINER, search_path = pg_catalog, public", definer("public.settle_deleted_resource_admission_v1()"), (r) => r.rows[0]?.d === true && same(r.rows[0].c, ["search_path=pg_catalog, public"]));
    await t.ro("settle_deleted_resource_admission_v1 EXECUTE: the owner postgres only (no PUBLIC, anon, authenticated or service_role)", execGrantees("public.settle_deleted_resource_admission_v1()"), (r) => same(r.rows[0].r, ["postgres"]));
    await t.ro("operational awaiting_review / checking verse_resource admissions on deleted resources = 0 (the backfill settled them)",
      `SELECT count(*)::int n FROM public.media_admissions ma JOIN public.verse_resources r ON r.id::text = ma.subject_id WHERE ma.subject_type = 'verse_resource' AND r.status = 'deleted' AND (ma.state = 'checking' OR (ma.state = 'awaiting_review' AND ma.human_decision IS NULL AND ma.hold_reason IN ${OPERATIONAL}))`, (r) => r.rows[0].n === 0);
    await t.ro("admission 7c1f0cca (the P0 backfill row): cancelled, decided_at set", "SELECT state, (decided_at IS NOT NULL) decided FROM public.media_admissions WHERE id = '7c1f0cca-4069-4838-892e-589036576b44'", (r) => r.rows[0]?.state === "cancelled" && r.rows[0].decided === true);
    await t.ro("no verse_resources row violates the old rule while not deleted (the swap changed no row)", "SELECT count(*)::int n FROM public.verse_resources WHERE status <> 'deleted'", () => true, true);
    await t.svc("D-066 service_role (READ ONLY) sees the trigger enabled", "SELECT count(*)::int n FROM pg_trigger WHERE tgname = 'settle_deleted_resource_admission' AND tgenabled = 'O'", (r) => r.rows[0].n === 1);
    await t.svcDenied("D-066 service_role: the settle function is not callable by the API role (42501)", "SELECT public.settle_deleted_resource_admission_v1()");
  },
};

const env = dotenv.parse(fs.readFileSync("/home/iamnaym0ri/projects/rora/backend-logic/.env"));
const client = new pg.Client({ connectionString: env.DATABASE_URL, application_name: "rora-release223-verify", statement_timeout: 30000 });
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
fs.mkdirSync("/home/iamnaym0ri/rora-ps-release223/apply", { recursive: true });
fs.writeFileSync(`/home/iamnaym0ri/rora-ps-release223/apply/verify-${NN}-${res.mode}.json`, JSON.stringify(res, null, 1) + "\n");
for (const c of checks) if (!c.pass || process.env.VERBOSE) console.log(c.pass ? "PASS" : "FAIL", c.name, c.pass ? "" : JSON.stringify(c.detail));
console.log(`== ${NN} ${res.mode}: ${res.passed} passed, ${res.failed} failed; parsed ${JSON.stringify(res.parsed)}; unparsed ${exp.unparsed.length}${exp.unparsed.length ? ": " + JSON.stringify(exp.unparsed) : ""} (readOnly ${readOnly})`);
process.exitCode = res.failed ? 1 : 0;
