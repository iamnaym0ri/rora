// PLATFORM-SWEEP §6 A: are the codes in backend-logic/test-codes.csv live?
// Each code is normalized and hashed IN MEMORY exactly as backerClaimCode.js
// does, and only the hashes are sent (as parameters). Output: counts only.
import fs from "node:fs"; import crypto from "node:crypto";
import { withReadOnly } from "./ro-client.mjs";
const rows = fs.readFileSync(new URL("../../../../../../backend-logic/test-codes.csv", import.meta.url), "utf8").trim().split(/\r?\n/).slice(1);
const hashes = rows.map((line) => crypto.createHash("sha256").update(String(line.split(",")[0] || "").trim().toUpperCase().replace(/[\s-]/g, "")).digest("hex"));
const out = await withReadOnly(async (q) => ({
  cols: await q("backer_claim_codes columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='backer_claim_codes' ORDER BY ordinal_position`),
  total: await q("backer_claim_codes rows (count)", `SELECT count(*)::int n FROM backer_claim_codes`),
  csvMatches: await q("csv codes by status / claimed / revoked (counts)", `SELECT status, (claimed_at IS NOT NULL) claimed, (revoked_at IS NOT NULL) revoked,
      (reservation_expires_at IS NOT NULL AND reservation_expires_at > now()) reserved_now, count(*)::int n
    FROM backer_claim_codes WHERE code_hash = ANY($1::text[]) GROUP BY 1,2,3,4 ORDER BY 1`, [hashes]),
  allByStatus: await q("all backer codes by status (counts)", `SELECT status, (claimed_at IS NOT NULL) claimed, count(*)::int n FROM backer_claim_codes GROUP BY 1,2 ORDER BY 1`),
}));
fs.writeFileSync(new URL("./a-test-codes-results.json", import.meta.url), JSON.stringify({ csvDataRows: rows.length, ...out }, null, 2) + "\n");
console.log("csvDataRows", rows.length); for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
