// Read-only (PLATFORM-SWEEP §1.3): prerequisites for CS-6 item 2 gaps G1 (owner media while an
// admission is open) and G2 (exhausted scanner retries end a message terminally); phase3-round3.md §14.
// Captures LIVE function definitions (code, not data) with their md5, grants, the admission state
// constraint, and COUNTS by state. No row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const FUNCS = ["authorize_owned_media_v4", "get_channel_hub_attachment_access_target", "media_safety_release_guard_v1",
  "media_safety_release_v1", "media_safety_fail_job_v1", "media_safety_apply_automated_decision_v1",
  "media_safety_restricted_codes_v1", "media_safety_admission_restricted_v1", "media_safety_sync_envelope_v1",
  "media_safety_held_target_v1", "media_safety_admission_job_v1", "media_safety_human_decision_v1", "media_safety_claim_jobs_v1",
  "media_safety_restricted_subject_v1", "media_post_shared_with_v1", "copyright_use_restricted_v1", "media_account_unavailable_v1",
  "media_canonical_verse_type_v1", "media_jsonb_truthy_v1", "media_resolve_verse_v1", "media_verse_is_available_v1", "authorize_owned_media",
  "media_value_references_v1", "account_content_hidden_v1", "media_safety_hold_subject_v1", "media_safety_hub_attachment_hold_v1",
  "media_safety_admission_write_guard_v1", "media_safety_admission_supersede_v1"];
const TABLES = ["verse_chat_channel_grants", "verse_engagement_settings", "channel_hub_message_attachments", "channel_hub_attachment_stages",
  "channel_hub_send_receipts", "media_admissions", "verse_platform_containment"];
const out = await withReadOnly(async (q) => ({
  functions: await q("function definitions", `SELECT p.oid::regprocedure::text sig, p.prosecdef, p.provolatile,
      pg_get_userbyid(p.proowner) owner, md5(pg_get_functiondef(p.oid)) md5, pg_get_functiondef(p.oid) def,
      has_function_privilege('service_role', p.oid, 'EXECUTE') service_role_exec,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon_exec,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authenticated_exec, p.proconfig
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname = ANY($1) ORDER BY 1`, [FUNCS]),
  admissionConstraints: await q("media_admissions constraints", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid='public.media_admissions'::regclass ORDER BY 1`),
  admissionIndexes: await q("media_admissions indexes", `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='media_admissions' ORDER BY 1`),
  admissionColumns: await q("media_admissions and moderation_subject_state columns", `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name IN ('media_admissions','moderation_subject_state') ORDER BY table_name, ordinal_position`),
  tableShapes: await q("column shapes for the proof fixture", `SELECT table_name, column_name, format_type(a.atttypid, a.atttypmod) type, ordinal_position
    FROM information_schema.columns c JOIN pg_attribute a ON a.attrelid = ('public.' || c.table_name)::regclass AND a.attname = c.column_name
    WHERE c.table_schema='public' AND c.table_name = ANY($1) ORDER BY table_name, ordinal_position`, [TABLES]),
  eventConstraints: await q("moderation_events constraints and columns", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid='public.moderation_events'::regclass ORDER BY 1`),
  eventColumns: await q("moderation_events column shapes", `SELECT column_name, format_type(a.atttypid, a.atttypmod) type FROM information_schema.columns c
    JOIN pg_attribute a ON a.attrelid='public.moderation_events'::regclass AND a.attname=c.column_name
    WHERE c.table_schema='public' AND c.table_name='moderation_events' ORDER BY ordinal_position`),
  eventTriggers: await q("triggers on media_admissions, moderation_subject_state, moderation_events", `SELECT tgrelid::regclass::text tbl, tgname, pg_get_triggerdef(oid) def
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.media_admissions'::regclass, 'public.moderation_subject_state'::regclass, 'public.moderation_events'::regclass) ORDER BY 1,2`),
  stateConstraints: await q("moderation_subject_state constraints", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
    WHERE conrelid='public.moderation_subject_state'::regclass ORDER BY 1`),
  admissionStates: await q("media_admissions by state and hold reason (counts)", `SELECT state, subject_type, hold_reason, count(*)::int n FROM public.media_admissions GROUP BY 1,2,3 ORDER BY 1,2,3`),
  subjectStates: await q("subject state by type/visibility/decision (counts)", `SELECT subject_type, visibility_state, decision_state, (actioned_by IS NOT NULL) actioned,
      (metadata ? 'admission') admission_marker, (metadata ? 'publicationGate') gate_marker, count(*)::int n
    FROM public.moderation_subject_state GROUP BY 1,2,3,4,5,6 ORDER BY 1,2,3,4,5,6`),
  jobStates: await q("moderation_media_jobs by status (counts)", `SELECT status, subject_type, (admission_id IS NOT NULL) admission, count(*)::int n FROM public.moderation_media_jobs GROUP BY 1,2,3 ORDER BY 1,2,3`),
  workerRoleGrants: await q("worker role execute on decision writers", `SELECT r.rolname, p.proname, has_function_privilege(r.oid, p.oid, 'EXECUTE') exec
    FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('media_safety_fail_job_v1','media_safety_apply_automated_decision_v1') AND r.rolname IN ('rora_media_worker','service_role') ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./cs6-g1g2-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? (k === "functions" ? JSON.stringify(v.rows.map(r => ({ sig: r.sig, md5: r.md5, len: r.def.length, sr: r.service_role_exec, anon: r.anon_exec, auth: r.authenticated_exec }))) : JSON.stringify(v.rows)) : `ERR ${v.code} ${v.message}`);
