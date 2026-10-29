// PLATFORM-SWEEP §1.4: did this pass's own portal session land in the audit
// trail? Counts by action type in the last hour, and the privileged accounts by
// tier/status with allowlist presence. No ids, names or addresses.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  recent: await q("privilege_audit_log actions in the last hour", `SELECT action_type, count(*)::int n FROM privilege_audit_log WHERE created_at > now() - interval '1 hour' GROUP BY 1 ORDER BY 1`),
  accounts: await q("privileged accounts by tier/status, allowlist set", `SELECT tier, status, count(*)::int n, count(*) FILTER (WHERE jsonb_typeof(ip_allowlist)='array' AND jsonb_array_length(ip_allowlist) > 0)::int with_allowlist FROM privileged_accounts GROUP BY 1,2 ORDER BY 1,2`),
  sessions: await q("privileged sessions open now", `SELECT count(*)::int open FROM privileged_sessions WHERE invalidated_at IS NULL AND expires_at > now()`),
}));
fs.writeFileSync(new URL("./portal-audit-check-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
