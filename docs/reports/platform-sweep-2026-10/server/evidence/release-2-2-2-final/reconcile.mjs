// PLATFORM-SWEEP release 2.2.2 final verification (server-verify-release exec server-mvyven9v-rcq0o, 2 Nov 2026):
// reconcile both phones' R2.2.2 test uploads and read the live queues, the re-check pass and the 2.2.2 tables.
// Audit role only (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1), ONE READ ONLY transaction, counts per status value and windowed
// row counts only (sweep_audit.value_counts / row_count); no ids, no row values. Pattern: release-2-2-1-final/reconcile.mjs.
// Window PHONES = 05:30:00Z (iPhone install ~05:30, first pick 05:37:33Z; Android's last test ~06:09Z).
// GRANT = 04:29:00Z (migration 26 applied; the grant smoke ran 04:4x-04:5xZ).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PHONES = "2026-11-02T05:30:00Z", GRANT = "2026-11-02T04:29:00Z";
const vc = (q, label, table, col, sinceCol = null, since = null) =>
  q(label, "SELECT * FROM sweep_audit.value_counts($1::regclass, $2::name, $3::name, $4::timestamptz)", [table, col, sinceCol, since]);
const rc = (q, label, table, sinceCol = null, since = null) =>
  q(label, "SELECT sweep_audit.row_count($1::regclass, $2::name, $3::timestamptz) AS n", [table, sinceCol, since]);
const out = await withReadOnly(async (q) => {
  const at = PHONES;
  const r = {};
  r.phones = {
    stages_by_status: await vc(q, "stages", "public.media_upload_stages", "status", "created_at", at),
    stages_published: await rc(q, "stages.published", "public.media_upload_stages", "published_at", at),
    composer_consumers: await rc(q, "consumers", "public.composer_stage_consumers", "consumed_at", at),
    admissions_by_state: await vc(q, "admissions", "public.media_admissions", "state", "admitted_at", at),
    admissions_hold_reason: await vc(q, "admissions.hold", "public.media_admissions", "hold_reason", "admitted_at", at),
    moderation_visibility: await vc(q, "mod.vis", "public.moderation_subject_state", "visibility_state", "created_at", at),
    moderation_decision: await vc(q, "mod.dec", "public.moderation_subject_state", "decision_state", "created_at", at),
    media_jobs_by_status: await vc(q, "jobs", "public.moderation_media_jobs", "status", "created_at", at),
    scan_part_sets: await rc(q, "partsets", "public.media_scan_part_sets", "created_at", at),
    screening_results: await rc(q, "screening", "public.media_screening_results", "created_at", at),
    prescreen_jobs: await rc(q, "prescreen", "public.media_prescreen_jobs", "created_at", at),
    removal_steps_requested: await rc(q, "removal.req", "public.media_removal_steps", "requested_at", at),
    removal_steps_completed: await rc(q, "removal.done", "public.media_removal_steps", "completed_at", at),
    object_cleanup_requested: await rc(q, "cleanup.req", "public.media_object_cleanup", "requested_at", at),
    object_cleanup_completed: await rc(q, "cleanup.done", "public.media_object_cleanup", "completed_at", at),
    release_outbox_created: await rc(q, "outbox.new", "public.media_safety_release_outbox", "created_at", at),
    release_outbox_done: await rc(q, "outbox.done", "public.media_safety_release_outbox", "done_at", at),
    rora_posts_created: await rc(q, "posts", "public.rora_posts", "created_at", at),
    verse_resources_created: await rc(q, "resources", "public.verse_resources", "created_at", at),
    verse_chat_messages_created: await rc(q, "room", "public.verse_chat_messages", "created_at", at),
    dm_messages_created: await rc(q, "verse.dm", "public.dm_messages", "created_at", at),
    main_messages_created: await rc(q, "main.dm", "public.main_messages", "created_at", at),
    room_receipts_created: await rc(q, "room.rcpt", "public.verse_chat_operation_receipts", "created_at", at),
    held_texts_created: await rc(q, "held", "public.held_texts", "created_at", at),
    privilege_audit: await rc(q, "priv", "public.privilege_audit_log", "created_at", at),
    verse_mod_actions: await rc(q, "vmod", "public.verse_moderation_actions", "created_at", at),
  };
  r.since_grant = {
    stages_by_status: await vc(q, "g.stages", "public.media_upload_stages", "status", "created_at", GRANT),
    composer_consumers: await rc(q, "g.consumers", "public.composer_stage_consumers", "consumed_at", GRANT),
    verse_resources_created: await rc(q, "g.resources", "public.verse_resources", "created_at", GRANT),
    removal_steps_requested: await rc(q, "g.removal.req", "public.media_removal_steps", "requested_at", GRANT),
    removal_steps_completed: await rc(q, "g.removal.done", "public.media_removal_steps", "completed_at", GRANT),
    object_cleanup_requested: await rc(q, "g.cleanup.req", "public.media_object_cleanup", "requested_at", GRANT),
    object_cleanup_completed: await rc(q, "g.cleanup.done", "public.media_object_cleanup", "completed_at", GRANT),
  };
  r.queues = {
    held_texts_by_state: await vc(q, "held.state", "public.held_texts", "state"),
    takedown_by_status: await vc(q, "takedown.status", "public.takedown_requests", "status"),
    child_safety_cases_by_state: await vc(q, "cs.state", "public.child_safety_cases", "state"),
    child_safety_cases_report_status: await vc(q, "cs.report", "public.child_safety_cases", "external_report_status"),
    child_safety_cases_opened_since_oct31: await rc(q, "cs.since31", "public.child_safety_cases", "opened_at", "2026-10-31T00:00:00Z"),
    admissions_all_by_state: await vc(q, "adm.all", "public.media_admissions", "state"),
    deletion_requests_by_status: await vc(q, "del.status", "public.account_deletion_requests", "status"),
    content_reports_by_status: await vc(q, "reports.status", "public.content_reports", "status"),
    upload_stages_by_status: await vc(q, "stages.all", "public.media_upload_stages", "status"),
    composer_consumers_all: await rc(q, "consumers.all", "public.composer_stage_consumers"),
    media_jobs_all_by_status: await vc(q, "jobs.all", "public.moderation_media_jobs", "status"),
    removal_steps_all: await rc(q, "removal.all", "public.media_removal_steps"),
    removal_steps_open: await rc(q, "removal.open", "public.media_removal_steps", "requested_at", "2000-01-01T00:00:00Z"),
  };
  r.recheck = {
    items: await rc(q, "rc.items", "public.media_recheck_items"),
    checked_since_phones: await rc(q, "rc.checked.phones", "public.media_recheck_items", "checked_at", PHONES),
    cycle_completed_since_grant: await rc(q, "rc.cycle.done", "public.media_recheck_control", "cycle_completed_at", GRANT),
    cycle_started_since_grant: await rc(q, "rc.cycle", "public.media_recheck_control", "cycle_started_at", GRANT),
    mode_log: await rc(q, "rc.log", "public.media_recheck_mode_log"),
    withholds: await rc(q, "rc.withholds", "public.media_object_withholds"),
    withhold_events: await rc(q, "rc.events", "public.media_object_withhold_events"),
  };
  return r;
});
fs.writeFileSync(new URL("./reconcile-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
const flat = (x) => x.ok ? (x.rows.length === 1 && "n" in x.rows[0] ? Number(x.rows[0].n) : Object.fromEntries(x.rows.map(r => [Object.values(r)[0] ?? "null", Number(Object.values(r)[1])]))) : `ERR ${x.code} ${x.message}`;
for (const [k, v] of Object.entries(out.result)) { console.log("==", k); for (const [kk, vv] of Object.entries(v)) console.log("  ", kk, JSON.stringify(flat(vv))); }
console.log("identity", out.identity, out.sessionRole, out.readOnly, out.startedAt);
