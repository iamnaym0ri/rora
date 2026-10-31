// PLATFORM-SWEEP release 2 final verification: reconcile the two phone test uploads and the smoke residue,
// and read the live queues. Audit role only (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1), one READ ONLY transaction,
// counts per status value and windowed row counts only (sweep_audit.value_counts / row_count); no ids, no row values.
// Windows: PHONES = 2026-10-31T21:40Z (both phone tests ran 21:46-22:03Z); SMOKE = 2026-10-31T20:50Z (the grant smoke, post 3490).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PHONES = "2026-10-31T21:40:00Z", SMOKE = "2026-10-31T20:50:00Z";
const vc = (q, label, table, col, sinceCol = null, since = null) =>
  q(label, "SELECT * FROM sweep_audit.value_counts($1::regclass, $2::name, $3::name, $4::timestamptz)", [table, col, sinceCol, since]);
const rc = (q, label, table, sinceCol = null, since = null) =>
  q(label, "SELECT sweep_audit.row_count($1::regclass, $2::name, $3::timestamptz) AS n", [table, sinceCol, since]);
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [w, at] of [["phones", PHONES], ["smoke", SMOKE]]) {
    r[w] = {
      stages_by_status: await vc(q, `${w}.stages`, "public.media_upload_stages", "status", "created_at", at),
      stages_published: await rc(q, `${w}.stages.published`, "public.media_upload_stages", "published_at", at),
      admissions_by_state: await vc(q, `${w}.admissions`, "public.media_admissions", "state", "admitted_at", at),
      admissions_hold_reason: await vc(q, `${w}.admissions.hold`, "public.media_admissions", "hold_reason", "admitted_at", at),
      moderation_visibility: await vc(q, `${w}.mod.vis`, "public.moderation_subject_state", "visibility_state", "created_at", at),
      moderation_decision: await vc(q, `${w}.mod.dec`, "public.moderation_subject_state", "decision_state", "created_at", at),
      media_jobs_by_status: await vc(q, `${w}.jobs`, "public.moderation_media_jobs", "status", "created_at", at),
      scan_part_sets: await rc(q, `${w}.partsets`, "public.media_scan_part_sets", "created_at", at),
      screening_results: await rc(q, `${w}.screening`, "public.media_screening_results", "created_at", at),
      removal_steps_requested: await rc(q, `${w}.removal.req`, "public.media_removal_steps", "requested_at", at),
      removal_steps_completed: await rc(q, `${w}.removal.done`, "public.media_removal_steps", "completed_at", at),
      object_cleanup_requested: await rc(q, `${w}.cleanup.req`, "public.media_object_cleanup", "requested_at", at),
      object_cleanup_completed: await rc(q, `${w}.cleanup.done`, "public.media_object_cleanup", "completed_at", at),
      release_outbox_created: await rc(q, `${w}.outbox.new`, "public.media_safety_release_outbox", "created_at", at),
      release_outbox_done: await rc(q, `${w}.outbox.done`, "public.media_safety_release_outbox", "done_at", at),
      main_messages_created: await rc(q, `${w}.dm`, "public.main_messages", "created_at", at),
      held_texts_created: await rc(q, `${w}.held`, "public.held_texts", "created_at", at),
    };
  }
  r.queues = {
    held_texts_by_state: await vc(q, "held.state", "public.held_texts", "state"),
    takedown_by_status: await vc(q, "takedown.status", "public.takedown_requests", "status"),
    child_safety_cases_by_state: await vc(q, "cs.state", "public.child_safety_cases", "state"),
    child_safety_cases_report_status: await vc(q, "cs.report", "public.child_safety_cases", "external_report_status"),
    child_safety_cases_total: await rc(q, "cs.total", "public.child_safety_cases"),
    child_safety_cases_opened_since_oct28: await rc(q, "cs.since28", "public.child_safety_cases", "opened_at", "2026-10-28T00:00:00Z"),
    child_safety_cases_opened_since_oct31: await rc(q, "cs.since31", "public.child_safety_cases", "opened_at", "2026-10-31T00:00:00Z"),
    child_safety_cases_updated_since_oct31: await rc(q, "cs.upd31", "public.child_safety_cases", "updated_at", "2026-10-31T00:00:00Z"),
    admissions_open_by_state: await vc(q, "adm.all", "public.media_admissions", "state"),
    deletion_requests_by_status: await vc(q, "del.status", "public.account_deletion_requests", "status"),
    content_reports_by_status: await vc(q, "reports.status", "public.content_reports", "status"),
  };
  return r;
});
fs.writeFileSync(new URL("./reconcile-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
const flat = (x) => x.ok ? (x.rows.length === 1 && "n" in x.rows[0] ? Number(x.rows[0].n) : Object.fromEntries(x.rows.map(r => [Object.values(r)[0] ?? "null", Number(Object.values(r)[1])]))) : `ERR ${x.code}`;
for (const [k, v] of Object.entries(out.result)) { console.log("==", k); for (const [kk, vv] of Object.entries(v)) console.log("  ", kk, JSON.stringify(flat(vv))); }
console.log("identity", out.identity, out.sessionRole, out.readOnly);
