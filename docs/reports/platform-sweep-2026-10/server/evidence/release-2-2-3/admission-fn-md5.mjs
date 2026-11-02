// PLATFORM-SWEEP release 2.2.3 (exec server-mvyw2q0i-htwhd): live md5 of the admission write guard and the restriction
// check that migration 29's settle trigger relies on (catalog only; md5 values, no bodies, no rows).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const names = ["media_safety_admission_write_guard_v1", "media_safety_admission_restricted_v1", "media_safety_restricted_subject_v1", "media_safety_restricted_codes_v1"];
const out = await withReadOnly(async (q) => Object.fromEntries(await Promise.all(names.map(async (n) => {
  const x = await q(n, "SELECT md5(pg_get_functiondef(p.oid)) m FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname='public' AND p.proname=$1", [n]);
  return [n, x.ok ? x.rows.map((r) => r.m) : x.message];
}))));
fs.writeFileSync(new URL("./admission-fn-md5-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result));
