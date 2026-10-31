// PLATFORM-SWEEP release 2 deploy verification (server-verify-deploy, read-only, 31 Oct 2026).
// One READ ONLY transaction through ../catalog/ro-client.mjs as the audit role (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1:
// the privileged fallback is refused). Catalog facts and counts only; no row values, no secrets.
// Expected objects are DERIVED from R's migration files 05-20 (tables, functions, triggers, indexes, roles, schemas).
import fs from "node:fs";
import path from "node:path";
import { withReadOnly } from "../catalog/ro-client.mjs";

const SQL_DIR = "/home/iamnaym0ri/projects/rora-main-b4/backend-logic/scripts/sql";
const files = fs.readdirSync(SQL_DIR).filter(f => /^PLATFORM_SWEEP_2026-10-(29|30|31)_(0[5-9]|1\d|20)_.*\.sql$/.test(f) && !f.includes("rollback")).sort();
// Only comments are stripped: DDL inside DO blocks counts. Session-scoped pg_temp helpers are excluded (they never persist).
const strip = s => s.replace(/--[^\n]*/g, "");
const unq = n => n.replace(/"/g, "").replace(/^public\./, "public.");
const expected = { table: new Map(), function: new Map(), trigger: new Map(), index: new Map(), role: new Map(), schema: new Map() };
for (const f of files) {
  const nn = f.match(/_(\d\d)_/)[1];
  const src = strip(fs.readFileSync(path.join(SQL_DIR, f), "utf8"));
  const add = (k, name) => { name = unq(name); if (/^pg_temp\./i.test(name)) return; if (!expected[k].has(name)) expected[k].set(name, nn); };
  for (const m of src.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w."]+)/gi)) add("table", m[1]);
  for (const m of src.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([\w."]+)\s*\(/gi)) add("function", m[1]);
  for (const m of src.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+([\w"]+)/gi)) add("trigger", m[1]);
  for (const m of src.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([\w"]+)/gi)) add("index", m[1]);
  for (const m of src.matchAll(/CREATE\s+ROLE\s+([\w"]+)/gi)) add("role", m[1]);
  for (const m of src.matchAll(/CREATE\s+SCHEMA\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w"]+)/gi)) add("schema", m[1]);
}
const split = n => n.includes(".") ? n.split(".") : ["public", n];

const out = await withReadOnly(async (q) => {
  const res = {};
  res.files = files.length;
  res.whoami = await q("whoami", "SELECT current_user AS u, current_setting('transaction_read_only') AS ro");
  // Existence of every derived object
  const missing = [];
  const counts = {};
  for (const [kind, map] of Object.entries(expected)) {
    counts[kind] = { expected: map.size, present: 0 };
    for (const [name, nn] of map) {
      const [s, n] = split(name);
      let sql, params;
      if (kind === "table") { sql = "SELECT count(*)::int c FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname=$1 AND c.relname=$2 AND c.relkind IN ('r','p')"; params = [s, n]; }
      if (kind === "function") { sql = "SELECT count(*)::int c FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname=$1 AND p.proname=$2"; params = [s, n]; }
      if (kind === "trigger") { sql = "SELECT count(*)::int c FROM pg_trigger WHERE tgname=$1 AND NOT tgisinternal"; params = [name.split(".").pop()]; }
      if (kind === "index") { sql = "SELECT count(*)::int c FROM pg_class WHERE relname=$1 AND relkind='i'"; params = [name.split(".").pop()]; }
      if (kind === "role") { sql = "SELECT count(*)::int c FROM pg_roles WHERE rolname=$1"; params = [name]; }
      if (kind === "schema") { sql = "SELECT count(*)::int c FROM pg_namespace WHERE nspname=$1"; params = [name]; }
      const r = await q(`${kind}:${name}`, sql, params);
      if (r.ok && r.rows[0].c > 0) counts[kind].present++; else missing.push({ kind, name, migration: nn, err: r.ok ? null : r.code });
    }
  }
  res.objects = counts; res.missing = missing;
  // Spot checks: RLS and runtime-identity privileges on the coordinator's named tables
  const spot = ["held_texts", "takedown_requests", "takedown_removal_runs", "takedown_removal_hashes", "takedown_removal_work", "parent_links"];
  res.spot = (await q("spot", `
    SELECT c.relname AS t, c.relrowsecurity AS rls,
      has_table_privilege('service_role', c.oid, 'SELECT') AS sr_select,
      has_table_privilege('service_role', c.oid, 'INSERT') AS sr_insert,
      has_table_privilege('service_role', c.oid, 'UPDATE') AS sr_update,
      has_table_privilege('service_role', c.oid, 'DELETE') AS sr_delete,
      has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('anon', c.oid, 'INSERT') OR has_table_privilege('anon', c.oid, 'UPDATE') OR has_table_privilege('anon', c.oid, 'DELETE') AS anon_any,
      has_table_privilege('authenticated', c.oid, 'SELECT') OR has_table_privilege('authenticated', c.oid, 'INSERT') OR has_table_privilege('authenticated', c.oid, 'UPDATE') OR has_table_privilege('authenticated', c.oid, 'DELETE') AS auth_any,
      (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname) AS policies
    FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
    WHERE ns.nspname='public' AND c.relname = ANY($1) ORDER BY 1`, [spot]));
  // The audit role (migration 14)
  res.auditRole = await q("audit-role", `
    SELECT rolname, rolcanlogin, rolinherit, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls, rolreplication, rolconnlimit,
      (SELECT count(*)::int FROM pg_db_role_setting s WHERE s.setrole=r.oid AND array_to_string(s.setconfig, ',') LIKE '%default_transaction_read_only=on%') AS ro_default
    FROM pg_roles r WHERE rolname='rora_audit_ro'`);
  // authorize_owned_media_v4 definition md5 (migration 19), raw and with CR stripped
  res.v4md5 = await q("v4-md5", `
    SELECT md5(pg_get_functiondef(p.oid)) AS raw, md5(replace(pg_get_functiondef(p.oid), E'\\r', '')) AS lf, count(*) OVER ()::int AS n
    FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.proname='authorize_owned_media_v4'`);
  // Migration 18: child_grooming in the reports reason CHECK (catalog text only)
  res.groomingCheck = await q("reason-check", `
    SELECT count(*)::int AS n FROM pg_constraint WHERE contype='c' AND pg_get_constraintdef(oid) LIKE '%child_grooming%'`);
  // Migration 20: 'failed' in a media-safety state CHECK
  res.failedState = await q("failed-state", `
    SELECT count(*)::int AS n FROM pg_constraint WHERE contype='c' AND pg_get_constraintdef(oid) LIKE '%''failed''%' AND conrelid::regclass::text ILIKE '%admission%'`);
  // A row read as the audit role must be refused (048)
  res.auditRowRead = await q("audit-row-read-refused", "SELECT 1 FROM public.held_texts LIMIT 1");
  return res;
});
const file = path.join(path.dirname(new URL(import.meta.url).pathname), "catalog-verify-results.json");
fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify({ identity: out.identity, sessionRole: out.sessionRole, readOnly: out.readOnly, files: out.result.files,
  objects: out.result.objects, missing: out.result.missing.length }, null, 0));
