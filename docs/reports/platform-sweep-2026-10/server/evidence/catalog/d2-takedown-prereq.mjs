// PS-SAFE-API-012: read-only prerequisites for migration 06. Role attributes of
// the API roles (no values), whether takedown_requests or its trigger function
// already exist, and the RLS pattern of a comparable restricted table.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  roles: await q("API role attributes", `SELECT rolname, rolbypassrls, rolsuper FROM pg_roles WHERE rolname IN ('service_role','anon','authenticated') ORDER BY 1`),
  exists: await q("names free", `SELECT to_regclass('public.takedown_requests') IS NOT NULL table_exists,
     (SELECT count(*) FROM pg_proc WHERE proname='takedown_requests_clock_v1') fn_count`),
  comparable: await q("legal_admin_tasks RLS and policy count", `SELECT c.relrowsecurity, (SELECT count(*) FROM pg_policies WHERE tablename='legal_admin_tasks') policies
     FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='legal_admin_tasks'`),
}));
fs.writeFileSync(new URL("./d2-takedown-prereq-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result));
