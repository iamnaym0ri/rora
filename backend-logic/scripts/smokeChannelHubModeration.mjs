// Live-DB smoke for migration 062 — confirms the three new tables
// accept service-role inserts via the same supabase client the API uses,
// and that the moderation/audit/analytics services round-trip cleanly.
//
// Inserts are scoped to a synthetic verse_id (-1) and the rows are
// cleaned up at the end. Safe to re-run; no real verses are touched.

import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const SYNTHETIC_VERSE_ID = -1;
const SYNTHETIC_USER_ID  = -1;

async function main() {
  const { supabase } = await import("../shared/db.js");
  const { recordVerseAuditEvent, listVerseAuditEvents } = await import("../verseArch/services/auditService.js");
  const {
    createReport,
    patchReport,
    getModerationSummary,
  } = await import("../verseArch/services/verseModerationService.js");

  console.log("1) Create report through moderation service …");
  const created = await createReport({
    verseId: SYNTHETIC_VERSE_ID,
    reporterUserId: SYNTHETIC_USER_ID,
    body: {
      target_type: "verse",
      reason: "spam",
      details: "smoke test",
    },
  });
  if (!created.ok) { console.error("createReport FAILED:", created); process.exit(2); }
  console.log("  created report id=" + created.report.id);

  console.log("2) Confirm created action row exists …");
  const { data: createdAction, error: createdActionErr } = await supabase
    .from("verse_moderation_actions")
    .select("id, action, to_status")
    .eq("report_id", created.report.id)
    .eq("action", "created")
    .maybeSingle();
  if (createdActionErr || !createdAction) {
    console.error("created action lookup FAILED:", createdActionErr || "missing row");
    process.exit(2);
  }
  console.log("  created action id=" + createdAction.id);

  console.log("3) Patch report to reviewing through moderation service …");
  const patched = await patchReport({
    verseId: SYNTHETIC_VERSE_ID,
    reportId: created.report.id,
    actorUserId: SYNTHETIC_USER_ID,
    isOwner: true,
    body: { status: "reviewing" },
  });
  if (!patched.ok) { console.error("patchReport FAILED:", patched); process.exit(2); }
  console.log("  patched status=" + patched.report.status);

  console.log("4) Confirm status_changed action row exists …");
  const { data: statusAction, error: statusActionErr } = await supabase
    .from("verse_moderation_actions")
    .select("id, action, from_status, to_status")
    .eq("report_id", created.report.id)
    .eq("action", "status_changed")
    .maybeSingle();
  if (statusActionErr || !statusAction) {
    console.error("status_changed action lookup FAILED:", statusActionErr || "missing row");
    process.exit(2);
  }
  console.log("  status_changed action id=" + statusAction.id);

  console.log("5) Record extra audit event via service helper …");
  const audit = await recordVerseAuditEvent({
    verseId: SYNTHETIC_VERSE_ID,
    actorUserId: SYNTHETIC_USER_ID,
    eventType: "moderation.report.created",
    entityType: "verse_moderation_report",
    entityId: String(created.report.id),
    summary: "smoke",
  });
  if (!audit.recorded || !audit.available) {
    console.error("audit recordVerseAuditEvent FAILED:", audit);
    process.exit(2);
  }
  console.log("  audit row id=" + audit.id);

  console.log("6) listVerseAuditEvents on synthetic verse …");
  const list = await listVerseAuditEvents({ verseId: SYNTHETIC_VERSE_ID, limit: 5 });
  if (!list.available) { console.error("audit list available=false"); process.exit(2); }
  if (!Array.isArray(list.events) || list.events.length === 0) {
    console.error("audit list empty"); process.exit(2);
  }
  console.log("  events returned: " + list.events.length);

  console.log("7) getModerationSummary on synthetic verse …");
  const summary = await getModerationSummary({ verseId: SYNTHETIC_VERSE_ID });
  if (!summary.available) { console.error("summary available=false"); process.exit(2); }
  console.log("  summary: " + JSON.stringify(summary));

  console.log("8) Clean up synthetic rows …");
  await supabase.from("verse_audit_events").delete().eq("verse_id", SYNTHETIC_VERSE_ID);
  await supabase.from("verse_moderation_actions").delete().eq("verse_id", SYNTHETIC_VERSE_ID);
  await supabase.from("verse_moderation_reports").delete().eq("verse_id", SYNTHETIC_VERSE_ID);
  console.log("  cleaned");

  console.log("\nLive-DB smoke PASSED.");
}

main().catch((err) => { console.error(err); process.exit(1); });
