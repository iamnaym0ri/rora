// PLATFORM-SWEEP §1.4: is the one open report owner-controlled test content?
// Booleans, ids of the report itself, dates and types only; no text, no names.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  open: await q("open reports by reporter in (28,30)", `SELECT r.id, r.created_at::date AS created_day, r.reason_code, r.subject_type, (r.reporter_user_id IN (28,30)) reporter_is_test_account,
      CASE r.subject_type
        WHEN 'post' THEN (SELECT (p.user_id IN (28,30)) FROM rora_posts p WHERE p.id::text = r.subject_id)
        WHEN 'comment' THEN (SELECT (c.user_id IN (28,30)) FROM rora_comments c WHERE c.id::text = r.subject_id)
        WHEN 'user_profile' THEN (r.subject_id IN ('28','30'))
      END subject_owned_by_test_account,
      CASE r.subject_type
        WHEN 'post' THEN (SELECT coalesce(p.text_content,'') LIKE '[sweep-test]%' FROM rora_posts p WHERE p.id::text = r.subject_id)
        WHEN 'comment' THEN (SELECT coalesce(c.text,'') LIKE '[sweep-test]%' FROM rora_comments c WHERE c.id::text = r.subject_id)
      END subject_is_sweep_test_text
    FROM content_reports r WHERE r.status IN ('open','under_review') ORDER BY r.created_at`),
}));
fs.writeFileSync(new URL("./portal-test-report-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
