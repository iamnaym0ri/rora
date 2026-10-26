import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  privileges: await q("S3 table privileges", `
    SELECT t AS table_name, r AS role,
           has_table_privilege(r, 'public.' || t, 'INSERT') AS can_insert, has_table_privilege(r, 'public.' || t, 'SELECT') AS can_select
      FROM unnest(ARRAY['platform_heartbeats','platform_probe_observations','verse_operational_rollups']) t,
           unnest(ARRAY['service_role','authenticator','anon','authenticated']) r ORDER BY 1, 2`),
  rls: await q("S3 RLS and policies", `
    SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
           (SELECT count(*) FROM pg_policies p WHERE p.tablename = c.relname)::int AS policies, pg_get_userbyid(c.relowner) AS owner
      FROM pg_class c WHERE c.relname IN ('platform_heartbeats','platform_probe_observations') AND c.relnamespace = 'public'::regnamespace`),
  constraints: await q("S3 unique keys (the upsert's ON CONFLICT target)", `
    SELECT conrelid::regclass::text AS rel, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint
     WHERE conrelid IN ('public.platform_heartbeats'::regclass, 'public.platform_probe_observations'::regclass) ORDER BY 1, 2`),
  indexes: await q("S3 indexes", `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE tablename IN ('platform_heartbeats','platform_probe_observations') ORDER BY 1, 2`),
  triggers: await q("S3 triggers", `SELECT tgrelid::regclass::text rel, tgname, tgenabled FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.platform_heartbeats'::regclass,'public.platform_probe_observations'::regclass)`),
  sessions: await q("S3 backend sessions by application (counts only)", `
    SELECT coalesce(nullif(application_name, ''), '(none)') AS app, usename, count(*)::int AS n FROM pg_stat_activity
     WHERE datname = current_database() GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 12`),
}));
fs.writeFileSync("/tmp/b6s2r2/o16/s3-catalog.json", JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out.result)) { console.log("==", k, v.ok ? "" : `ERROR ${v.code} ${v.message}`); for (const r of v.rows || []) console.log("  ", JSON.stringify(r)); }
console.log("readOnly", out.readOnly, out.startedAt);
