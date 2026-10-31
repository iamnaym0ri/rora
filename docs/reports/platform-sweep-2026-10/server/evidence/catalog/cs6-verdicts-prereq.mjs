// Read-only (PLATFORM-SWEEP §1.3): prerequisites for migration 16 (CS-6 item 3, known-content verdicts). Names only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  prerequisites: await q("CHILD-SAFETY-L1 tables present", `SELECT to_regclass('public.child_safety_known_content_evidence') evidence,
    to_regclass('public.child_safety_known_content_pending') pending`),
  namesFree: await q("new names unused", `SELECT to_regclass('public.known_content_clearances') tbl,
    to_regclass('public.child_safety_known_content_evidence_content_idx') idx,
    to_regprocedure('public.known_content_prior_match_v1(text)') prior,
    to_regprocedure('public.known_content_clearances_v1(bigint,text[],text,integer)') clearances,
    to_regprocedure('public.record_known_content_clearances_v1(bigint,text[],text)') record`),
  evidenceColumns: await q("evidence columns 16 reads", `SELECT column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND table_name='child_safety_known_content_evidence' AND column_name IN ('content_sha256','vendor_test') ORDER BY 1`),
  pendingColumns: await q("pending columns 16 reads", `SELECT column_name, data_type FROM information_schema.columns
    WHERE table_schema='public' AND table_name='child_safety_known_content_pending' AND column_name IN ('operation','vendor_test') ORDER BY 1`),
}));
fs.writeFileSync(new URL("./cs6-verdicts-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
