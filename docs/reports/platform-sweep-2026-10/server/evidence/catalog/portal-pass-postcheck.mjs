// Read-only (BEGIN TRANSACTION READ ONLY): after the SWEEP-SOCIAL portal action pass of
// 29 Oct 02:21Z, the final state of the two test DM subjects, the two reports' status,
// and the moderation events written for them since the pass began (types and actor kind
// only; no content values).
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  subjects: await q("DM 336/337 state after the pass", `SELECT subject_id, visibility_state, decision_state, reason_codes, owner_user_id
      FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id IN ('336','337') ORDER BY subject_id`),
  reports: await q("the two sweep reports after the pass", `SELECT id, status, resolved_at IS NOT NULL AS resolved
      FROM content_reports WHERE id IN ('7b819c68-2ede-4e19-b566-132a852236f9','6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73') ORDER BY id`),
  events: await q("moderation events on the two subjects since the pass began", `SELECT subject_id, event_type, count(*)::int n
      FROM moderation_events WHERE subject_type='main_dm_message' AND subject_id IN ('336','337') AND created_at >= '2026-10-29T02:21:00Z'
      GROUP BY 1,2 ORDER BY 1,2`),
  otherOpenReports: await q("open reports remaining (count only; report 040 untouched)", `SELECT count(*)::int n FROM content_reports WHERE status='open'`),
}));
fs.writeFileSync(new URL("./portal-pass-postcheck-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
