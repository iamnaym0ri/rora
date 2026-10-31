// Read-only (PLATFORM-SWEEP §1.3): which message tables register their media in media_storage_references
// (CS-3 anchor media hold; phase3-round3.md §12). Source table names and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  bySource: await q("media_storage_references rows by source_table (counts)", `SELECT source_table, count(*)::int n FROM public.media_storage_references GROUP BY 1 ORDER BY 1`),
  fenceFn: await q("fence and session functions present", `SELECT to_regprocedure('public.touch_media_fence_v1(text,text)') fence,
    to_regprocedure('public.child_safety_operator_session_v1(uuid,uuid)') session,
    to_regprocedure('public.begin_media_storage_removal_v1(text,text,text)') removal_text3`),
  removalFns: await q("begin_media_storage_removal_v1 overloads", `SELECT oid::regprocedure::text f FROM pg_proc WHERE proname = 'begin_media_storage_removal_v1'`),
}));
fs.writeFileSync(new URL("./cs3-media-refs-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
