// PLATFORM-SWEEP §1.4: SWEEP-SOCIAL test reports (reporter 28 or 30) filed since
// the sweep began, by status and whether the subject belongs to 28 or 30.
// Counts, ids of the reports themselves and types only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  since: await q("reports by 28/30 since 28 Oct", `SELECT r.id, r.status, r.reason_code, r.subject_type, r.created_at,
      CASE r.subject_type
        WHEN 'post' THEN (SELECT (p.user_id IN (28,30)) FROM rora_posts p WHERE p.id::text = r.subject_id)
        WHEN 'comment' THEN (SELECT (c.user_id IN (28,30)) FROM rora_comments c WHERE c.id::text = r.subject_id)
        WHEN 'user_profile' THEN (r.subject_id IN ('28','30'))
      END subject_owned_by_test_account
    FROM content_reports r WHERE r.reporter_user_id IN (28,30) AND r.created_at >= '2026-10-28' ORDER BY r.created_at`),
  verseReports: await q("verse moderation reports by 28/30 since 28 Oct (count)", `SELECT count(*)::int n FROM verse_moderation_reports WHERE created_at >= '2026-10-28' AND (to_jsonb(verse_moderation_reports)->>'reporter_user_id')::bigint IN (28,30)`),
}));
fs.writeFileSync(new URL("./portal-test-reports-since-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
