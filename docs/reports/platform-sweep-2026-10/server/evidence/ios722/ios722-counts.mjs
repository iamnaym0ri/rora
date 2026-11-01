// PS-FUNC-IOS-722 (iMac #1628): did the iPhone's cancelled Aesthetic post (account 28, Verse 1, ~01:14Z 1 Nov 2026)
// write anything? Read-only, through the audit role rora_audit_ro (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1), one READ ONLY
// transaction, aggregate counts by state only (sweep_audit.value_counts): no row, name or value is read.
// Positive control: the window from 00:50Z must count the Main DM stage the HTTP log shows at 00:53:15Z (201).
//   RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 node docs/reports/platform-sweep-2026-10/server/evidence/ios722/ios722-counts.mjs
import { withReadOnly } from "../catalog/ro-client.mjs";

const WINDOWS = { control_from_0050: "2026-11-01T00:50:00Z", post_from_0113: "2026-11-01T01:13:00Z" };
const out = await withReadOnly(async (q) => {
  const result = {};
  for (const [name, since] of Object.entries(WINDOWS)) {
    result[name] = {
      media_upload_stages_status: await q(`stages ${name}`, "SELECT * FROM sweep_audit.value_counts('public.media_upload_stages'::regclass, 'status', 'created_at', $1::timestamptz)", [since]),
      media_admissions_state: await q(`admissions ${name}`, "SELECT * FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'state', 'admitted_at', $1::timestamptz)", [since]),
      moderation_media_jobs_status: await q(`jobs ${name}`, "SELECT * FROM sweep_audit.value_counts('public.moderation_media_jobs'::regclass, 'status', 'created_at', $1::timestamptz)", [since]),
    };
  }
  return result;
});
process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
