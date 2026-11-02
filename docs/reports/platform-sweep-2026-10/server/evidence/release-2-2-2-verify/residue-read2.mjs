// Read-only (audit role, ONE READ ONLY transaction): rows created since migration 26 in the tables the smoke wrote. Counts only.
import { withReadOnly } from "../catalog/ro-client.mjs";
const SINCE = "2026-11-02T04:29:00Z";
const s = await withReadOnly(async (raw) => {
  const out = {};
  for (const [t, c] of [["rora_posts", "created_at"], ["verse_resources", "created_at"], ["verse_chat_messages", "created_at"], ["verse_chat_operation_receipts", "created_at"], ["moderation_subject_state", "created_at"], ["media_admissions", "created_at"]]) {
    const r = await raw(`n-${t}`, "SELECT sweep_audit.row_count($1::regclass, $2, $3::timestamptz)::bigint n", [`public.${t}`, c, SINCE]);
    out[`${t} since 26`] = r.ok ? Number(r.rows[0].n) : { code: r.code, message: r.message };
  }
  for (const [t, col] of [["verse_resources", "status"], ["moderation_subject_state", "visibility_state"], ["media_admissions", "state"]]) {
    const r = await raw(`vc-${t}`, "SELECT * FROM sweep_audit.value_counts($1::regclass, $2, 'created_at', $3::timestamptz)", [`public.${t}`, col, SINCE]);
    out[`${t}.${col} since 26`] = r.ok ? r.rows : { code: r.code, message: r.message };
  }
  return out;
});
console.log(JSON.stringify(s.result, null, 1));
