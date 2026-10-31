// Dating only (windowed counts; no ids): the open content report and the two child-safety cases. Audit role, READ ONLY.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => {
  const r = {};
  r.reportCols = await q("cols", "SELECT array_agg(attname ORDER BY attnum) AS c FROM pg_attribute WHERE attrelid='public.content_reports'::regclass AND attnum>0 AND NOT attisdropped AND atttypid IN ('timestamptz'::regtype,'timestamp'::regtype)");
  for (const d of ["2026-09-01","2026-10-01","2026-10-06","2026-10-07","2026-10-28","2026-10-31"]) {
    r[`reports_open_since_${d}`] = await q(`ro${d}`, "SELECT * FROM sweep_audit.value_counts('public.content_reports'::regclass,'status'::name,'created_at'::name,$1::timestamptz)", [d + "T00:00:00Z"]);
    r[`cases_opened_since_${d}`] = await q(`co${d}`, "SELECT sweep_audit.row_count('public.child_safety_cases'::regclass,'opened_at'::name,$1::timestamptz) AS n", [d + "T00:00:00Z"]);
    r[`cases_resolved_since_${d}`] = await q(`cr${d}`, "SELECT sweep_audit.row_count('public.child_safety_cases'::regclass,'resolved_at'::name,$1::timestamptz) AS n", [d + "T00:00:00Z"]);
  }
  r.reasonCounts = await q("reasons", "SELECT * FROM sweep_audit.value_counts('public.content_reports'::regclass,'reason_code'::name)");
  r.caseSubjects = await q("cs.subject", "SELECT * FROM sweep_audit.value_counts('public.child_safety_cases'::regclass,'subject_type'::name)");
  return r;
});
fs.writeFileSync(new URL("./dating-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : "ERR " + v.code + " " + v.message);
