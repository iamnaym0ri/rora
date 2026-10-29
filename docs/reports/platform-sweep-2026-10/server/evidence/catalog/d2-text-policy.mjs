// Read-only (BEGIN TRANSACTION READ ONLY): iMac cross-check §3.2 (PS-SAFE-API-011).
// Shape of the ACTIVE policy's text rules (element types and thresholds only; no terms),
// and write-time text verdicts by subject type (counts).
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  shape: await q("active policy: blocklist element types and thresholds",
    `SELECT version, (SELECT count(*) FROM jsonb_array_elements(policy_config->'textBlocklist') e WHERE jsonb_typeof(e) = 'string')::int string_entries,
            (SELECT count(*) FROM jsonb_array_elements(policy_config->'textBlocklist') e WHERE jsonb_typeof(e) = 'object')::int object_entries,
            policy_config->'autoQuarantineThresholds'->>'confidenceScore' quarantine_score,
            policy_config->'autoFlagThresholds'->>'confidenceScore' flag_score
       FROM moderation_policy_versions WHERE is_active`),
  verdicts: await q("moderation_subject_state: decision x visibility x subject_type (counts)",
    `SELECT subject_type, decision_state, visibility_state, count(*)::int n FROM moderation_subject_state
      WHERE decision_state IN ('flagged','pending_review') GROUP BY 1,2,3 ORDER BY 1,2,3`),
}));
fs.writeFileSync(new URL("./d2-text-policy-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
