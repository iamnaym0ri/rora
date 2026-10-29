// Read-only (BEGIN TRANSACTION READ ONLY via ro-client): before the SWEEP-SOCIAL portal
// action pass, what fires on a moderation state change? Trigger and function NAMES only;
// the two reported DM subjects' state row existence and visibility (no content values).
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  triggers: await q("triggers on moderation_subject_state", `SELECT t.tgname, p.proname, t.tgenabled FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid='public.moderation_subject_state'::regclass AND NOT t.tgisinternal ORDER BY 1`),
  subjects: await q("reported DM subjects: state rows (existence, visibility, decision, owner id only)", `SELECT subject_type, subject_id, visibility_state, decision_state, owner_user_id
      FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id IN ('336','337') ORDER BY subject_id`),
  reports: await q("the two sweep reports (status, subject, reason, reporter id only)", `SELECT id, status, subject_type, subject_id, reason_code, reporter_user_id
      FROM content_reports WHERE id IN ('7b819c68-2ede-4e19-b566-132a852236f9','6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73') ORDER BY id`),
}));
fs.writeFileSync(new URL("./portal-pass-preflight-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 1));
