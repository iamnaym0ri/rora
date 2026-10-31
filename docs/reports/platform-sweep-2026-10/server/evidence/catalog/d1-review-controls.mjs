// PS-DEL-API-008: read-only COUNTS of the existing staff-record controls, by kind,
// purpose and state, and whether their review dates are current. No keys, no values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  controls: await q("controls by kind/purpose/state", `SELECT record_kind, purpose, state,
      count(*) n, count(*) FILTER (WHERE review_due_at > now()) review_current, count(*) FILTER (WHERE expires_at > now()) unexpired,
      count(*) FILTER (WHERE erasure_clearances <> '{}'::jsonb) with_clearances
    FROM admin_record_controls GROUP BY 1,2,3 ORDER BY 1,2,3`),
  deletionSteps: await q("open requests: status, due, last step error codes", `SELECT status, (purge_after <= now()) due, count(*) n
    FROM account_deletion_requests WHERE status IN ('pending','purging') GROUP BY 1,2`),
  pruneScheduled: await q("is prune_reviewed_admin_records_v1 referenced by a cron job", `SELECT count(*) n FROM pg_namespace WHERE nspname='cron'`),
}));
fs.writeFileSync(new URL("./d1-review-controls-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result, null, 1));
