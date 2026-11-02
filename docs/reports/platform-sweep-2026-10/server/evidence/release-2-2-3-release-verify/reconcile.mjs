// PLATFORM-SWEEP release 2.2.3 release verification (server-verify-release exec server-mvzjspy5-wmllh), read-only.
// ONE READ ONLY transaction as the audit role rora_audit_ro (RORA_SWEEP_REQUIRE_AUDIT_ROLE=1): counts only through
// sweep_audit.row_count / value_counts (whole tables or a time window), to reconcile the two phones' 2.2.3 install
// actions (android 17:03:51-17:30:04Z, iPhone 17:1x-17:31Z) and the queues. No row is read; no value is printed
// beyond status codes and counts.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PHONES = "2026-11-02T17:00:00Z", IPOST = "2026-11-02T17:23:00Z", IPOST2 = "2026-11-02T17:24:00Z", SWITCH = "2026-11-01T20:05:47Z";
const s = await withReadOnly(async (q) => {
  const out = { who: (await q("who", "SELECT current_user u, current_setting('transaction_read_only') ro, now() at time zone 'utc' at")).rows[0], n: {}, v: {} };
  const n = async (label, t, col, since) => { const r = col ? await q(label, "SELECT sweep_audit.row_count($1::regclass, $2, $3::timestamptz)::bigint n", [t, col, since]) : await q(label, "SELECT sweep_audit.row_count($1::regclass)::bigint n", [t]); out.n[label] = r.ok ? Number(r.rows[0].n) : { code: r.code }; };
  const v = async (label, t, c, col, since) => { const r = col ? await q(label, "SELECT value, row_count::bigint n FROM sweep_audit.value_counts($1::regclass, $2, $3, $4::timestamptz)", [t, c, col, since]) : await q(label, "SELECT value, row_count::bigint n FROM sweep_audit.value_counts($1::regclass, $2)", [t, c]); out.v[label] = r.ok ? Object.fromEntries(r.rows.map((x) => [x.value ?? "null", Number(x.n)])) : { code: r.code }; };
  // stages (the iPhone's 2ee830cb is bracketed by created_at 17:23:00 / 17:24:00)
  await v("stages status, whole table", "public.media_upload_stages", "status");
  await v("stages status, created since 17:00", "public.media_upload_stages", "status", "created_at", PHONES);
  await v("stages status, created since 17:23:00", "public.media_upload_stages", "status", "created_at", IPOST);
  await v("stages status, created since 17:24:00", "public.media_upload_stages", "status", "created_at", IPOST2);
  await v("stages status, published since 17:00", "public.media_upload_stages", "status", "published_at", PHONES);
  await n("composer_stage_consumers since 17:00", "public.composer_stage_consumers", "consumed_at", PHONES);
  await n("composer_stage_consumers whole table", "public.composer_stage_consumers");
  await n("prescreen jobs created since 17:00", "public.media_prescreen_jobs", "created_at", PHONES);
  await n("prescreen jobs created since 17:23:00", "public.media_prescreen_jobs", "created_at", IPOST);
  await n("prescreen jobs finished since 17:00", "public.media_prescreen_jobs", "finished_at", PHONES);
  await n("screening results created since 17:00", "public.media_screening_results", "created_at", PHONES);
  await n("screening results created since 17:23:00", "public.media_screening_results", "created_at", IPOST);
  await n("owned_media_objects created since 17:00", "public.owned_media_objects", "created_at", PHONES);
  await n("owned_media_objects created since 17:23:00", "public.owned_media_objects", "created_at", IPOST);
  await n("owned_media_objects deleted since 17:00", "public.owned_media_objects", "deleted_at", PHONES);
  // parents
  await n("rora_posts created since 17:00 (remaining)", "public.rora_posts", "created_at", PHONES);
  await n("verse_chat_messages created since 17:00 (remaining)", "public.verse_chat_messages", "created_at", PHONES);
  await n("verse_resources created since 17:00", "public.verse_resources", "created_at", PHONES);
  await n("verse_resources deleted since 17:00", "public.verse_resources", "deleted_at", PHONES);
  // admissions and moderation
  await v("admissions state, admitted since 17:00", "public.media_admissions", "state", "admitted_at", PHONES);
  await v("admissions state, whole table", "public.media_admissions", "state");
  await v("admissions hold_reason, whole table", "public.media_admissions", "hold_reason");
  await v("subject state visibility, created since 17:00", "public.moderation_subject_state", "visibility_state", "created_at", PHONES);
  await v("subject state decision, created since 17:00", "public.moderation_subject_state", "decision_state", "created_at", PHONES);
  await v("subject state decision, whole table (queue)", "public.moderation_subject_state", "decision_state");
  await v("moderation_media_jobs status, whole table", "public.moderation_media_jobs", "status");
  await v("moderation_media_jobs status, created since 17:00", "public.moderation_media_jobs", "status", "created_at", PHONES);
  // 070
  await n("removal steps total", "public.media_removal_steps");
  await n("removal steps completed", "public.media_removal_steps", "completed_at", "1970-01-01T00:00:00Z");
  await n("removal steps requested since 17:00", "public.media_removal_steps", "requested_at", PHONES);
  await n("removal steps requested since 16:13:03 (2.2.3 deploy)", "public.media_removal_steps", "requested_at", "2026-11-02T16:13:03Z");
  await n("removal steps retrying (next attempt >= now-10min)", "public.media_removal_steps", "next_attempt_at", new Date(Date.now() - 600000).toISOString());
  await n("storage fences updated since 17:00", "public.media_storage_fences", "updated_at", PHONES);
  // re-check, withholds
  await n("recheck items checked since the switch", "public.media_recheck_items", "checked_at", SWITCH);
  await n("recheck cycles completed since the switch", "public.media_recheck_control", "cycle_completed_at", SWITCH);
  await n("withholds whole table", "public.media_object_withholds");
  await n("withhold events whole table", "public.media_object_withhold_events");
  // queues
  for (const [t, c] of [["content_reports", "status"], ["verse_moderation_reports", "status"], ["takedown_requests", "status"], ["child_safety_cases", "state"], ["held_texts", "state"], ["account_deletion_requests", "status"], ["parent_links", "state"]]) await v(`${t}.${c}, whole table`, `public.${t}`, c);
  return out;
});
const res = { startedAt: s.startedAt, identity: s.identity, sessionRole: s.sessionRole, ...s.result };
fs.writeFileSync(new URL("./reconcile.txt", import.meta.url), JSON.stringify(res, null, 1) + "\n");
console.log(JSON.stringify(res, null, 1));
