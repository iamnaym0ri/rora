// Read-only (PLATFORM-SWEEP §1.3): prerequisites for the child_grooming report reason (owner decision 31 Oct,
// CS-3 / PS-SAFE-API-908; phase3-round3.md §16). Constraint and index definitions, dependencies and COUNTS only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  reportConstraints: await q("content_reports constraints", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid='public.content_reports'::regclass ORDER BY 1`),
  reasonCounts: await q("content_reports by reason code (counts)", `SELECT reason_code, count(*)::int n FROM public.content_reports GROUP BY 1 ORDER BY 1`),
  restrictedFnUsers: await q("indexes, constraints and views whose definition names media_safety_restricted_codes_v1", `
    SELECT 'index' kind, indexrelid::regclass::text name FROM pg_index WHERE pg_get_indexdef(indexrelid) LIKE '%media_safety_restricted_codes_v1%'
    UNION ALL SELECT 'constraint', conname FROM pg_constraint WHERE pg_get_constraintdef(oid) LIKE '%media_safety_restricted_codes_v1%'
    UNION ALL SELECT 'view', c.oid::regclass::text FROM pg_class c WHERE c.relkind IN ('v','m') AND pg_get_viewdef(c.oid) LIKE '%media_safety_restricted_codes_v1%'`),
  restrictedFnCallers: await q("functions whose body calls media_safety_restricted_codes_v1 (names only)", `SELECT p.oid::regprocedure::text sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosrc LIKE '%media_safety_restricted_codes_v1%' ORDER BY 1`),
  restrictedFn: await q("media_safety_restricted_codes_v1 definition", `SELECT md5(pg_get_functiondef(p.oid)) md5, pg_get_functiondef(p.oid) def, p.provolatile
    FROM pg_proc p WHERE p.oid = 'public.media_safety_restricted_codes_v1()'::regprocedure`),
  reportTriggers: await q("triggers on content_reports", `SELECT tgname, pg_get_triggerdef(oid) def FROM pg_trigger WHERE tgrelid='public.content_reports'::regclass AND NOT tgisinternal ORDER BY 1`),
  childSafetyCaseConstraints: await q("child_safety_cases constraints", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid='public.child_safety_cases'::regclass ORDER BY 1`),
}));
fs.writeFileSync(new URL("./cs3-grooming-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 1500) : `ERR ${v.code} ${v.message}`);
