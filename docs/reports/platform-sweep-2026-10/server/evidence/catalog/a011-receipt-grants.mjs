// PS-SAFE-API-011 (011-B): read-only check that the API role can read the three
// operation-receipt tables the text gate probes before screening a retry.
// Privileges and column names only; no rows.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const T = ["client_operation_receipts", "verse_dm_operation_receipts", "channel_hub_send_receipts"];
const out = await withReadOnly(async (q) => ({
  select: await q("service_role SELECT", `SELECT t, has_table_privilege('service_role', 'public.'||t, 'SELECT') svc_select FROM unnest($1::text[]) t`, [T]),
  columns: await q("probe columns", `SELECT table_name, string_agg(column_name, ',' ORDER BY ordinal_position) cols FROM information_schema.columns
    WHERE table_schema='public' AND table_name = ANY($1) AND column_name IN ('user_id','kind','operation_id','actor_user_id','verse_id','action_id') GROUP BY 1 ORDER BY 1`, [T]),
}));
fs.writeFileSync(new URL("./a011-receipt-grants-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result));
