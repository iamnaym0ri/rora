// Read-only (PLATFORM-SWEEP §1.3): prerequisites for CS-6 item 4 (forward reuse of L1/L2 verdicts;
// phase3-round3.md §10). Names, grants and counts only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  tables: await q("screening results and clearances present", `SELECT to_regclass('public.media_screening_results') screening,
    to_regclass('public.known_content_clearances') clearances`),
  screeningGrants: await q("service_role on media_screening_results", `SELECT has_table_privilege('service_role','public.media_screening_results','SELECT') sel,
    has_table_privilege('service_role','public.media_screening_results','INSERT') ins`),
  screeningRows: await q("completed screening rows (count)", `SELECT count(*)::int n FROM public.media_screening_results WHERE status = 'completed'`),
  clearanceFn: await q("migration 16 functions present", `SELECT to_regprocedure('public.known_content_clearances_v1(bigint,text[],text,integer)') lookup,
    to_regprocedure('public.record_known_content_clearances_v1(bigint,text[],text)') record`),
}));
fs.writeFileSync(new URL("./cs6-forward-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
