// PLATFORM-SWEEP release 2.1 deploy verification (server-verify-deploy, read-only, 1 Nov 2026).
// One READ ONLY transaction through ../catalog/ro-client.mjs as the audit role (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1:
// the privileged fallback is refused). Migration 21 on public.oauth_identities: catalog facts only (ACL,
// column, comment, RLS, policies, privileges by role). No row is read; no value is printed.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";

const TRACK_B = fs.readFileSync("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql", "utf8");
const m = /COMMENT ON COLUMN public\.oauth_identities\.provider_refresh_token_enc IS\s+'([^']+)'\s+'([^']+)';/.exec(TRACK_B);
const expectedComment = m ? m[1] + m[2] : null;

const session = await withReadOnly(async (raw) => {
  const q = async (...args) => { const r = await raw(...args); if (!r.ok) throw new Error(`${r.label}: ${r.code} ${r.message}`); return r.rows; };
  const res = {};
  res.whoami = (await q("whoami", "SELECT current_user AS u, current_setting('transaction_read_only') AS ro"))[0];
  res.acl = (await q("acl", `SELECT r.rolname AS role, a.privilege_type AS priv FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
    JOIN pg_roles r ON r.oid = a.grantee WHERE c.oid = 'public.oauth_identities'::regclass ORDER BY 1, 2`)).map((x) => `${x.role}:${x.priv}`);
  res.columnAcls = Number((await q("columnAcls", `SELECT count(*)::int n FROM pg_attribute WHERE attrelid = 'public.oauth_identities'::regclass
    AND attnum > 0 AND NOT attisdropped AND attacl IS NOT NULL`))[0].n);
  res.rls = (await q("rls", "SELECT relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class WHERE oid = 'public.oauth_identities'::regclass"))[0];
  res.policies = (await q("policies", "SELECT policyname, cmd, roles::text AS roles FROM pg_policies WHERE schemaname = 'public' AND tablename = 'oauth_identities' ORDER BY 1"));
  const col = (await q("column", `SELECT a.atttypid::regtype::text AS type, a.attnotnull AS notnull, a.atthasdef AS hasdef,
    col_description(a.attrelid, a.attnum) AS comment FROM pg_attribute a
    WHERE a.attrelid = 'public.oauth_identities'::regclass AND a.attname = 'provider_refresh_token_enc' AND NOT a.attisdropped`))[0] || null;
  res.column = col ? { type: col.type, notnull: col.notnull, hasdef: col.hasdef, commentMatchesTrackB: col.comment === expectedComment } : null;
  res.privileges = {};
  for (const role of ["anon", "authenticated", "service_role"]) {
    res.privileges[role] = {};
    for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"]) {
      res.privileges[role][p] = (await q(`priv:${role}:${p}`, "SELECT has_table_privilege($1, 'public.oauth_identities', $2) AS v", [role, p]))[0].v;
    }
    res.privileges[role].anyColumnSelect = (await q(`col:${role}`, "SELECT has_any_column_privilege($1, 'public.oauth_identities', 'SELECT') AS v", [role]))[0].v;
  }
  res.securityDefinerReaders = await q("definers", `SELECT p.proname, p.prosecdef AS definer,
    has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
    AND p.proname IN ('disconnect_oauth_identity_v1','protected_fields_progress_v1','protected_fields_copies_progress_v1') ORDER BY 1`);
  res.serverVersion = (await q("version", "SHOW server_version"))[0].server_version;
  return res;
});
const out = { startedAt: session.startedAt, sessionRole: session.sessionRole, identity: session.identity, ...session.result };

const want = ["postgres:DELETE", "postgres:INSERT", "postgres:MAINTAIN", "postgres:REFERENCES", "postgres:SELECT", "postgres:TRIGGER", "postgres:TRUNCATE", "postgres:UPDATE",
  "service_role:DELETE", "service_role:INSERT", "service_role:MAINTAIN", "service_role:REFERENCES", "service_role:SELECT", "service_role:TRIGGER", "service_role:TRUNCATE", "service_role:UPDATE"];
const none = (role) => Object.entries(out.privileges[role]).every(([, v]) => v === false);
out.pass = out.whoami?.ro === "on" && out.whoami?.u === "rora_audit_ro"
  && JSON.stringify(out.acl) === JSON.stringify(want) && out.columnAcls === 0
  && out.rls?.on === true && out.policies.length === 2
  && out.column?.type === "text" && out.column?.notnull === false && out.column?.hasdef === false && out.column?.commentMatchesTrackB === true
  && none("anon") && none("authenticated")
  && ["SELECT", "INSERT", "UPDATE", "DELETE"].every((p) => out.privileges.service_role[p] === true)
  && out.securityDefinerReaders.every((f) => f.definer === true && f.anon_exec === false && f.auth_exec === false);
fs.writeFileSync(new URL("./catalog-verify-results.json", import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
process.stdout.write(`${JSON.stringify({ pass: out.pass, acl: out.acl.length, columnAcls: out.columnAcls, column: out.column, anonNone: none("anon"), authNone: none("authenticated"), service: out.privileges.service_role, policies: out.policies.length, definers: out.securityDefinerReaders.length })}\n`);
