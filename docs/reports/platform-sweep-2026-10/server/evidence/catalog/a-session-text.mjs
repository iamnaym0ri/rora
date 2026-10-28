// PLATFORM-SWEEP §6 A GAP 6 and D2-L2, read-only (§1.3). Counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  sessions: await q("session rows: sealed vs legacy plain (counts)", `SELECT count(*) FILTER (WHERE (sess->>'enc') IS NOT NULL)::int sealed,
      count(*) FILTER (WHERE (sess->>'enc') IS NULL)::int legacy_plain, count(*) FILTER (WHERE (sess->>'enc') IS NULL AND expire > now())::int legacy_plain_live FROM session`),
  textPolicy: await q("active policy text rule counts", `SELECT version,
      CASE WHEN jsonb_typeof(policy_config->'textBlocklist')='array' THEN jsonb_array_length(policy_config->'textBlocklist') END text_blocklist,
      CASE WHEN jsonb_typeof(policy_config->'autoRemovePatterns')='array' THEN jsonb_array_length(policy_config->'autoRemovePatterns') END auto_remove,
      CASE WHEN jsonb_typeof(policy_config->'holdPatterns')='array' THEN jsonb_array_length(policy_config->'holdPatterns') END hold_patterns,
      (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(policy_config) k) config_keys
    FROM moderation_policy_versions WHERE is_active`),
  policyVersions: await q("policy versions (count)", `SELECT count(*)::int n FROM moderation_policy_versions`),
}));
fs.writeFileSync(new URL("./a-session-text-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
