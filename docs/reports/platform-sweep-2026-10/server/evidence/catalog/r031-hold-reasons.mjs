// Read-only (BEGIN TRANSACTION READ ONLY): PS-AGE-API-031 restricted state.
// The live hold function (definition sha256 and its reason list only), any
// CHECK on rora.eligibility_review_reason, the functions that read that
// column, and counts of held accounts by reason. Names, hashes and counts only.
import fs from "node:fs";
import crypto from "node:crypto";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => {
  const def = await q("hold_account_eligibility_v1 definition", `SELECT pg_get_functiondef(p.oid) d FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='hold_account_eligibility_v1'`);
  const text = def.rows?.[0]?.d || "";
  const list = (text.match(/p_reason NOT IN \(([^)]*)\)/) || [])[1] || null;
  return {
    holdFunction: { label: def.label, ok: def.ok, count: def.rows?.length ?? 0, sha256: text ? crypto.createHash("sha256").update(text.replace(/\r/g, "")).digest("hex") : null, reasonList: list,
      inListOccurrences: (text.match(/p_reason NOT IN \(/g) || []).length },
    reasonChecks: await q("CHECK constraints on rora mentioning eligibility_review_reason", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.rora'::regclass AND contype='c' AND pg_get_constraintdef(oid) ILIKE '%eligibility_review_reason%'`),
    readers: await q("functions whose source mentions eligibility_review_reason (names only)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosrc ILIKE '%eligibility_review_reason%' ORDER BY 1`),
    heldByReason: await q("held accounts by reason (counts)", `SELECT coalesce(eligibility_review_reason,'(null)') reason, count(*)::int n FROM rora WHERE eligibility_review_required GROUP BY 1 ORDER BY 1`),
    grants: await q("EXECUTE on hold_account_eligibility_v1", `SELECT r.rolname, has_function_privilege(r.oid, 'public.hold_account_eligibility_v1(bigint,text)', 'EXECUTE') can FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') ORDER BY 1`),
  };
});
fs.writeFileSync(new URL("./r031-hold-reasons-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
