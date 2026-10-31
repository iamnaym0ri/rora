// Read-only (PLATFORM-SWEEP §1.3): prerequisites for migration 17 (CS-2 in-call report call details;
// phase3-round3.md §10). Column names and types, grants, counts only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const cols = (t) => `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='${t}' ORDER BY ordinal_position`;
const out = await withReadOnly(async (q) => ({
  reportCols: await q("content_reports columns", cols("content_reports")),
  sessionCols: await q("call_sessions columns", cols("call_sessions")),
  participantCols: await q("call_participants columns", cols("call_participants")),
  nameFree: await q("new names unused", `SELECT to_regclass('public.content_report_call_contexts') tbl,
    to_regprocedure('public.record_report_call_context_v1(uuid,uuid)') fn`),
  grants: await q("service_role privileges", `SELECT t, has_table_privilege('service_role', 'public.'||t, 'SELECT') sel FROM unnest(ARRAY['content_reports','call_sessions','call_participants']) t`),
  counts: await q("rows (counts)", `SELECT (SELECT count(*) FROM public.call_sessions)::int sessions, (SELECT count(*) FROM public.call_participants)::int participants,
    (SELECT count(*) FROM public.call_sessions WHERE created_at < now() - interval '90 days')::int sessions_older_90d`),
}));
fs.writeFileSync(new URL("./cs2-report-call-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
