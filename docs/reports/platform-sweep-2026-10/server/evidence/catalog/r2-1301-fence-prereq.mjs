// PS-SAFE-API-011 / iMac #1301: read-only prerequisites of migration 11's write
// fence. Names, types and counts only; no rows.
//   - the three receipt tables and client_operation_tombstones: key column types;
//   - existing triggers on them (no name clash with held_text_receipt_fence);
//   - held_texts and the two fence functions are still absent (11 is unapplied).
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const T = ["client_operation_receipts", "verse_dm_operation_receipts", "channel_hub_send_receipts", "client_operation_tombstones"];
const out = await withReadOnly(async (q) => ({
  keyColumns: await q("key column types", `SELECT table_name, column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND table_name = ANY($1) AND column_name IN ('user_id','kind','operation_id','actor_user_id','verse_id','action_id','reason') ORDER BY 1,2`, [T]),
  triggers: await q("existing triggers on the receipt tables", `SELECT c.relname, t.tgname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname = ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`, [T]),
  absent: await q("held_texts and the fence functions", `SELECT to_regclass('public.held_texts')::text held_texts,
    (SELECT count(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('held_text_decision_fence_v1','held_text_receipt_fence_v1')) fence_functions`),
}));
fs.writeFileSync(new URL("./r2-1301-fence-prereq-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result));
