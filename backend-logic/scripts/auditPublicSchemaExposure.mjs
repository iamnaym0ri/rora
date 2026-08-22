// =====================================================================
// Command Panel V2 — Phase 7.1 §3.3 — public-schema exposure survey
// =====================================================================
//
// "If `system_settings` was left this way, others may have been."
//
// They were. This is the survey, kept as a re-runnable artifact rather than a
// number pasted into a report, because a security posture is only true on the
// day it is measured.
//
//   node scripts/auditPublicSchemaExposure.mjs          # human-readable
//   node scripts/auditPublicSchemaExposure.mjs --json   # machine-readable
//   node scripts/auditPublicSchemaExposure.mjs --fail-on-exposed   # CI gate
//
// ── WHAT THE CATEGORIES MEAN, AND WHY RLS IS THE ONLY REAL GATE ────────────
//
// This project sits at Supabase's blanket default: `GRANT ALL ON ALL TABLES IN
// SCHEMA public TO anon, authenticated`. Effectively EVERY table carries
// `anon=arwdDxtm`. So a grant is not evidence of intent and its absence is not
// evidence of safety — the question that actually decides reachability is
// whether RLS is on, and if it is, what the policies say.
//
//   EXPOSED         RLS off + anon/authenticated hold INSERT/UPDATE/DELETE.
//                   A browser holding only the public key can write the table.
//                   Nothing else is consulted. This is the `system_settings`
//                   class.
//   EXPOSED_READ    RLS off + a read grant only. Readable by any browser.
//   CLOSED_NO_GRANT RLS off but the API roles hold nothing. Unreachable through
//                   PostgREST, though nothing stops a later blanket GRANT.
//   POLICY_GATED    RLS on WITH policies. Reachable, and correctness depends
//                   entirely on what those policies say — NOT audited here.
//                   Counting these as safe would be the same mistake in a
//                   different place.
//   SERVICE_ONLY    RLS on with ZERO policies. Every non-BYPASSRLS role is
//                   refused every row regardless of grant. This is the posture
//                   every table this program created uses, and the one
//                   `system_settings` was moved to on 2026-08-20.
//
// The survey does NOT judge POLICY_GATED tables. Reading 68 policy bodies is a
// separate piece of work with a separate authorization, and a survey that
// guessed would be worse than one that says plainly what it did not check.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const DML = ["INSERT", "UPDATE", "DELETE"];

export const EXPOSURE = Object.freeze({
  EXPOSED: "EXPOSED",
  EXPOSED_READ: "EXPOSED_READ",
  CLOSED_NO_GRANT: "CLOSED_NO_GRANT",
  POLICY_GATED: "POLICY_GATED",
  SERVICE_ONLY: "SERVICE_ONLY",
});

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    /* no file */
  }
  return null;
}

/**
 * Pure: classify one measured table row. Exported so a contract test can drive
 * it with no database.
 *
 * THE THROW IS THE POINT. `information_schema.role_table_grants.privilege_type`
 * is the DOMAIN type `character_data`, and `pg` has no parser for an array of an
 * unknown domain — so `array_agg(privilege_type)` arrives as the raw STRING
 * "{DELETE,INSERT,…}". `new Set(thatString)` is a set of CHARACTERS, `has("INSERT")`
 * is false, and every browser-writable table classifies as read-only. The first
 * run of this survey did exactly that: it reported EXPOSED: 0 against a database
 * with 35 browser-writable tables. Refusing a non-array is what turns that from a
 * quiet wrong answer into a loud one.
 */
export function classifyExposure({ rls, policies, apiPrivileges }) {
  if (apiPrivileges != null && !Array.isArray(apiPrivileges)) {
    throw new TypeError(
      `apiPrivileges must be an array of privilege tokens, received ${typeof apiPrivileges}: ${String(apiPrivileges).slice(0, 60)}. `
      + "Cast privilege_type to ::text in the aggregate — an array of an unparsed domain type arrives as a string.",
    );
  }
  const privileges = new Set(apiPrivileges || []);
  if (rls) return policies > 0 ? EXPOSURE.POLICY_GATED : EXPOSURE.SERVICE_ONLY;
  if (DML.some((privilege) => privileges.has(privilege))) return EXPOSURE.EXPOSED;
  if (privileges.size > 0) return EXPOSURE.EXPOSED_READ;
  return EXPOSURE.CLOSED_NO_GRANT;
}

export async function surveyPublicSchema(client) {
  const { rows } = await client.query(`
    select c.relname                                as table_name,
           c.relrowsecurity                         as rls,
           c.relforcerowsecurity                    as forced,
           (select count(*)::int from pg_policies p
             where p.schemaname = 'public' and p.tablename = c.relname) as policies,
           -- ::text on BOTH the aggregated value and the empty default. Without
           -- it these arrive as raw strings; see classifyExposure's throw.
           coalesce((select array_agg(distinct g.privilege_type::text order by g.privilege_type::text)
                     from information_schema.role_table_grants g
                     where g.table_schema = 'public' and g.table_name = c.relname
                       and g.grantee in ('anon', 'authenticated')), '{}'::text[]) as api_privileges,
           coalesce((select array_agg(distinct g.grantee::text order by g.grantee::text)
                     from information_schema.role_table_grants g
                     where g.table_schema = 'public' and g.table_name = c.relname
                       and g.grantee in ('anon', 'authenticated')), '{}'::text[]) as api_roles,
           (select s.n_live_tup from pg_stat_user_tables s
             where s.schemaname = 'public' and s.relname = c.relname) as approx_rows
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname`);

  return rows.map((row) => ({
    table: row.table_name,
    rls: row.rls === true,
    forced: row.forced === true,
    policies: Number(row.policies),
    apiRoles: row.api_roles || [],
    apiPrivileges: row.api_privileges || [],
    approxRows: row.approx_rows == null ? null : Number(row.approx_rows),
    exposure: classifyExposure({
      rls: row.rls === true,
      policies: Number(row.policies),
      apiPrivileges: row.api_privileges || [],
    }),
  }));
}

async function main() {
  const asJson = process.argv.includes("--json");
  const failOnExposed = process.argv.includes("--fail-on-exposed");
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(1);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  let survey;
  try {
    survey = await surveyPublicSchema(client);
  } finally {
    await client.end();
  }

  const byExposure = new Map();
  for (const row of survey) {
    if (!byExposure.has(row.exposure)) byExposure.set(row.exposure, []);
    byExposure.get(row.exposure).push(row);
  }
  const exposed = byExposure.get(EXPOSURE.EXPOSED) || [];

  if (asJson) {
    console.log(JSON.stringify({
      measuredAt: new Date().toISOString(),
      tables: survey.length,
      counts: Object.fromEntries([...byExposure].map(([k, v]) => [k, v.length])),
      survey,
    }, null, 2));
  } else {
    console.log(`public schema exposure survey — ${survey.length} tables, measured ${new Date().toISOString()}\n`);
    for (const key of Object.values(EXPOSURE)) {
      const group = byExposure.get(key) || [];
      console.log(`${key}: ${group.length}`);
    }
    console.log(`\n── ${EXPOSURE.EXPOSED} — a browser holding only the public key can WRITE these ──`);
    for (const row of exposed.slice().sort((a, b) => (b.approxRows ?? 0) - (a.approxRows ?? 0))) {
      console.log(`  ${row.table.padEnd(42)} ~${String(row.approxRows ?? "?").padStart(6)} rows   grants: ${row.apiPrivileges.join(",")}`);
    }
    const readOnly = byExposure.get(EXPOSURE.EXPOSED_READ) || [];
    if (readOnly.length) {
      console.log(`\n── ${EXPOSURE.EXPOSED_READ} — readable by any browser ──`);
      for (const row of readOnly) console.log(`  ${row.table}`);
    }
    console.log(`\n── ${EXPOSURE.POLICY_GATED} — NOT AUDITED. Reachable; correctness lives in the policy bodies ──`);
    console.log(`  ${(byExposure.get(EXPOSURE.POLICY_GATED) || []).length} tables. This survey does not read policies and must not be quoted as clearing them.`);
    console.log(`\n── ${EXPOSURE.SERVICE_ONLY} — RLS on, zero policies: refused to every non-BYPASSRLS role ──`);
    console.log(`  ${(byExposure.get(EXPOSURE.SERVICE_ONLY) || []).map((r) => r.table).join(", ")}`);
  }

  if (failOnExposed && exposed.length > 0) {
    console.error(`\n✗ ${exposed.length} table(s) are browser-writable.`);
    process.exit(1);
  }
  process.exit(0);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  main().catch((error) => {
    console.error("✗ survey failed:", error.message);
    process.exit(1);
  });
}
