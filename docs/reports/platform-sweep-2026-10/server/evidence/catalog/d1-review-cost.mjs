// PS-DEL-API-008: read-only sizing of the staff-record candidate scan (row COUNTS and
// one timing of the candidate function for a NON-EXISTENT subject id, so no person's
// records are read). Decides the portal's batch size.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  sizes: await q("row counts", `SELECT (SELECT count(*) FROM privilege_audit_log) audit_rows, (SELECT count(*) FROM user_case_notes) note_rows,
     (SELECT count(*) FROM platform_audience_daily) audience_rows`),
  timing: await q("candidate scan timing, subject -1 (absent)", `SELECT count(*) n, extract(milliseconds FROM clock_timestamp() - s.t0) ms
     FROM (SELECT clock_timestamp() t0) s, LATERAL admin_privacy_candidates_internal_v1(-1, NULL) c GROUP BY s.t0`),
}));
fs.writeFileSync(new URL("./d1-review-cost-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result, null, 1));
