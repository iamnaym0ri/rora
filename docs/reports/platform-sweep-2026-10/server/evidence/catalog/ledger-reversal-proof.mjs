// Read-only (BEGIN TRANSACTION READ ONLY): proof that the server's own SWEEP-SOCIAL
// ledger is reversed (PLATFORM-SWEEP server-findings). The sweep portal account is
// looked up by its username, read from ~/.config/rora-sweep/portal.env at use time and
// passed as a query parameter; the username, the account id and session ids are never
// printed. Output: column names, counts, action types, states.
import fs from "node:fs"; import os from "node:os"; import { createRequire } from "node:module";
import { withReadOnly } from "./ro-client.mjs";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const user = require("dotenv").parse(fs.readFileSync(`${os.homedir()}/.config/rora-sweep/portal.env`)).PORTAL_USER;
const SINCE = "2026-10-28T00:00:00Z";
const out = await withReadOnly(async (q) => ({
  sessionColumns: await q("privileged_sessions columns (names only)", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='privileged_sessions' ORDER BY ordinal_position`),
  account: await q("the sweep account: tier and status only", `SELECT tier, status FROM privileged_accounts WHERE username = $1`, [user]),
  sessions: await q("the sweep account's portal sessions since 28 Oct: total, still open now", `SELECT count(*)::int total, count(*) FILTER (WHERE s.invalidated_at IS NULL AND s.expires_at > now())::int open_now
      FROM privileged_sessions s JOIN privileged_accounts a ON a.id = s.account_id WHERE a.username = $1 AND s.created_at >= $2`, [user, SINCE]),
  audit: await q("the sweep account's own audit actions since 28 Oct (types and counts)", `SELECT l.action_type, count(*)::int n
      FROM privilege_audit_log l JOIN privileged_accounts a ON a.id = l.actor_account_id WHERE a.username = $1 AND l.created_at >= $2 GROUP BY 1 ORDER BY 1`, [user, SINCE]),
  subjects: await q("DM 336/337 moderation state now", `SELECT subject_id, visibility_state, decision_state FROM moderation_subject_state
      WHERE subject_type='main_dm_message' AND subject_id IN ('336','337') ORDER BY subject_id`),
  reports: await q("the two sweep reports now", `SELECT id, status FROM content_reports WHERE id IN ('7b819c68-2ede-4e19-b566-132a852236f9','6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73') ORDER BY id`),
  openReports: await q("open reports (count only; the 6 Oct report is untouched)", `SELECT count(*)::int n FROM content_reports WHERE status='open'`),
  heldBySweep: await q("subjects the sweep account left hidden (actioned_by = sweep account and not visible)", `SELECT count(*)::int n FROM moderation_subject_state m JOIN privileged_accounts a ON a.id::text = m.actioned_by::text
      WHERE a.username = $1 AND m.visibility_state <> 'visible'`, [user]),
}));
fs.writeFileSync(new URL("./ledger-reversal-proof-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
