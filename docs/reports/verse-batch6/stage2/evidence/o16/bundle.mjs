// O16 live-read bundle (owner grant 25 Oct), one READ ONLY transaction.
// Every query returns ids, states, counts, timestamps, system vocabulary or a
// Verse's public name only: no message/report/note text, no URLs or storage
// keys, no profile data. Output: /tmp/b6s2r2/o16/bundle.json
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const NAMED = ["MY LIBLARY", "BroadR", "MyArchive", "Another Lay", "MY HANGOUT SPOT", "Reader Alt layout", "my beautiful verse"];
const KNOWN = [195, 306, 215, 214];
const WORKS = [3485, 3486, 3487];
const writerClass = `CASE WHEN writer_id LIKE 'local.%' THEN 'local' WHEN writer_id ~ '^[0-9a-f-]{8}' THEN 'railway' ELSE 'other' END`;

const out = await withReadOnly(async (q) => {
  const r = {};
  r.R0_named = await q("resolve the named Verses", `
    SELECT verse_id, compiled_payload->>'name' AS name, compiled_payload->'manifest'->'recipe'->>'key' AS recipe, status, owner_user_id
      FROM verses WHERE verse_id = ANY($1) OR compiled_payload->>'name' = ANY($2) ORDER BY verse_id`, [KNOWN, NAMED]);
  const nine = (r.R0_named.rows || []).map((row) => row.verse_id);
  const byName = (name) => (r.R0_named.rows || []).find((row) => row.name === name)?.verse_id ?? null;
  const broadR = byName("BroadR"), anotherLay = byName("Another Lay"), myLiblary = byName("MY LIBLARY");

  r.S1_panel_contract = await q("S1 stored panel contract per live Verse", `
    SELECT verse_id, compiled_payload->>'name' AS name, compiled_payload->'manifest'->'recipe'->>'key' AS recipe,
           compiled_payload->'manifest'->'runtime'->'commandPanel'->>'contractVersion' AS contract_version,
           jsonb_array_length(coalesce(jsonb_path_query_array(compiled_payload->'manifest'->'runtime'->'commandPanel'->'capabilities'->'operationalControls',
             '$[*] ? (exists(@.surfaces)).key'), '[]'::jsonb)) AS controls_with_surfaces
      FROM verses WHERE status = 'active' AND compiled_payload->'manifest'->'recipe'->>'key' IN ('reader','channel_hub','showcase_wall')
     ORDER BY verse_id`);
  r.S2_instances = await q("S2 active recipe instance per named Verse", `
    SELECT verse_id, recipe_key, archetype_key, variant_key, status, (runtime_flags ? 'designStudio') AS studio_flag
      FROM verse_recipe_instances WHERE verse_id = ANY($1) ORDER BY verse_id, status`, [nine]);

  // S3 monitoring
  r.S3_heartbeat_summary = await q("S3 heartbeat store summary", `
    SELECT count(*)::int AS rows, min(tick_at) AS earliest, max(tick_at) AS latest,
           count(*) FILTER (WHERE tick_at > now() - interval '24 hours')::int AS last_24h,
           count(*) FILTER (WHERE tick_at > now() - interval '7 days')::int AS last_7d,
           count(DISTINCT writer_id)::int AS writers FROM platform_heartbeats`);
  r.S3_heartbeat_writers = await q("S3 heartbeat writers (class, short prefix, release prefix)", `
    SELECT ${writerClass} AS writer_class, left(writer_id, 8) AS writer_prefix, left(coalesce(release_id,''), 8) AS release_prefix,
           count(*)::int AS ticks, min(tick_at) AS first_tick, max(tick_at) AS last_tick, max(cadence_seconds) AS cadence
      FROM platform_heartbeats GROUP BY 1, 2, 3 ORDER BY last_tick DESC LIMIT 20`);
  r.S3_heartbeat_newest = await q("S3 newest 20 heartbeat ticks", `
    SELECT tick_at, observed_at, ${writerClass} AS writer_class, left(writer_id, 8) AS writer_prefix, left(coalesce(release_id,''), 8) AS release_prefix
      FROM platform_heartbeats ORDER BY tick_at DESC LIMIT 20`);
  r.S3_probe_summary = await q("S3 probe observations per probe", `
    SELECT probe_key, count(*)::int AS rows, max(tick_at) AS latest,
           (array_agg(outcome ORDER BY tick_at DESC))[1] AS last_outcome, (array_agg(reason ORDER BY tick_at DESC))[1] AS last_reason
      FROM platform_probe_observations GROUP BY 1 ORDER BY 1`);
  r.S3_probe_newest = await q("S3 newest 20 probe observations", `
    SELECT probe_key, tick_at, outcome, reason, ${writerClass} AS writer_class, left(writer_id, 8) AS writer_prefix
      FROM platform_probe_observations ORDER BY tick_at DESC LIMIT 20`);
  r.S3_health_rollups = await q("S3 health rollups for BroadR and Another Lay", `
    SELECT verse_id, count(*)::int AS rows, max(bucket_start) AS newest_bucket, max(recomputed_at) AS newest_recompute,
           count(DISTINCT metric_key)::int AS metrics
      FROM verse_operational_rollups WHERE verse_id = ANY($1) AND metric_key LIKE 'health.%' GROUP BY 1 ORDER BY 1`, [[broadR, anotherLay].filter(Boolean)]);

  r.S4_broadr_events = await q("S4 BroadR operational events (60 days)", `
    SELECT event_family, event_name, outcome_class, count(*)::int AS n, max(created_at) AS newest
      FROM verse_operational_events WHERE verse_id = $1 AND created_at > now() - interval '60 days' GROUP BY 1, 2, 3 ORDER BY newest DESC LIMIT 60`, [broadR]);
  r.S4_broadr_works = await q("S4 BroadR works (count, newest)", `
    SELECT count(*)::int AS works, max(created_at) AS newest FROM rora_posts WHERE verse_id = $1::text`, [String(broadR)]);

  r.S5_description_fields = await q("S5 where descriptions live (presence and length only)", `
    SELECT verse_id, length(builder_config->>'description') AS bc_description, length(builder_config->'reader'->>'description') AS bc_reader_description,
           length(builder_config->>'tagline') AS bc_tagline, length(builder_config->>'authorDescription') AS bc_author_description,
           length(compiled_payload->>'tagline') AS cp_tagline, length(compiled_payload->'manifest'->'recipe'->>'subtitle') AS recipe_subtitle
      FROM verses WHERE verse_id = ANY($1) ORDER BY verse_id`, [nine]);
  r.S6_member_resources = await q("S6 active resources created by someone other than the owner, per recipe", `
    SELECT ri.recipe_key, count(*)::int AS n FROM verse_resources res JOIN verses v ON v.verse_id = res.verse_id
      JOIN verse_recipe_instances ri ON ri.verse_id = v.verse_id AND ri.status = 'active'
     WHERE res.status = 'active' AND res.created_by_user_id IS DISTINCT FROM v.owner_user_id GROUP BY 1 ORDER BY 1`);
  r.S7_owner_log = await q("S7 owner log action counts", `
    SELECT verse_id, action_type, count(*)::int AS n FROM verse_owner_audit_events
     WHERE verse_id = ANY($1) GROUP BY 1, 2 ORDER BY 1, 3 DESC`, [[broadR, 195, 306, anotherLay, myLiblary].filter(Boolean)]);
  r.S8_setup_labels = await q("S8 stored setup labels (system copy)", `
    SELECT verse_id, compiled_payload->'manifest'->'recipe'->>'key' AS recipe,
           jsonb_path_query_array(compiled_payload, '$.manifest.recipe.firstRunTasks[*].label') AS labels
      FROM verses WHERE verse_id = ANY($1) AND compiled_payload->'manifest'->'recipe'->>'key' IN ('reader','showcase_wall') ORDER BY verse_id`, [nine]);
  r.S9_engagement = await q("S9 verse_engagement_settings", `
    SELECT count(*)::int AS rows, count(*) FILTER (WHERE comments_members_only)::int AS members_only FROM verse_engagement_settings`);
  r.S12_roles_defined = await q("S12 Verses with custom roles defined", `
    SELECT verse_id, jsonb_array_length(governance->'roles') AS roles FROM verses
     WHERE jsonb_typeof(governance->'roles') = 'array' AND jsonb_array_length(governance->'roles') > 0 ORDER BY verse_id`);
  r.S12_roles_held = await q("S12 memberships carrying a custom role", `
    SELECT verse_id, metadata->>'custom_role' AS role, status, count(*)::int AS n FROM verse_memberships
     WHERE metadata ? 'custom_role' GROUP BY 1, 2, 3 ORDER BY 1, 2`);
  r.S13_reports = await q("S13 reports in Reader/Showcase Verses (counts only)", `
    SELECT v.verse_id, v.compiled_payload->'manifest'->'recipe'->>'key' AS recipe, rep.target_type, rep.status, rep.reporter_type, count(*)::int AS n
      FROM verse_moderation_reports rep JOIN verses v ON v.verse_id = rep.verse_id
     WHERE v.compiled_payload->'manifest'->'recipe'->>'key' IN ('reader','showcase_wall') GROUP BY 1, 2, 3, 4, 5 ORDER BY 1`);
  r.S14_access_requests = await q("S14 access requests", `SELECT verse_id, status, count(*)::int AS n FROM verse_channel_access_requests GROUP BY 1, 2 ORDER BY 1, 2`);
  r.S14_grants = await q("S14 channel grants", `SELECT verse_id, status, count(*)::int AS n FROM verse_chat_channel_grants GROUP BY 1, 2 ORDER BY 1, 2`);

  // S16 / W-1 held media
  r.S16_held_resources = await q("S16 held file resources by type and admission state", `
    SELECT res.verse_id, res.resource_type, res.mime_type, res.metadata->'mediaAdmission'->>'state' AS admission, res.metadata->>'authority' AS authority,
           count(*)::int AS n, min(res.created_at) AS oldest, max(res.created_at) AS newest
      FROM verse_resources res WHERE res.moderation_status = 'removed' AND res.metadata ? 'mediaAdmission' AND res.status = 'active'
     GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, newest DESC`);
  r.W1_works = await q("W-1 works 3485/3486/3487: cover resource and its state", `
    SELECT p.id AS work_id, p.verse_id, p.created_at, (p.metadata->'showcase'->>'coverResourceId') IS NOT NULL AS has_cover,
           res.status, res.moderation_status, res.storage_access_mode, res.metadata->>'authority' AS authority,
           res.metadata->>'bindingStatus' AS binding_status, res.metadata->'mediaAdmission'->>'state' AS resource_admission, res.mime_type, res.size_bytes,
           left(res.id::text, 8) AS resource_prefix
      FROM rora_posts p LEFT JOIN verse_resources res ON res.id::text = lower(p.metadata->'showcase'->>'coverResourceId')
     WHERE p.id = ANY($1) ORDER BY p.id`, [WORKS]);
  r.W1_admissions = await q("W-1 admissions for those cover resources", `
    SELECT p.id AS work_id, a.subject_type, a.state, a.origin, a.hold_reason, a.required_capabilities, jsonb_array_length(a.objects) AS objects,
           (SELECT array_agg(DISTINCT o->>'class') FROM jsonb_array_elements(a.objects) o) AS classes,
           a.admitted_at, a.decided_at, a.released_at, a.assessment IS NOT NULL AS has_assessment, a.assessment->'decision'->>'action' AS decision_action,
           a.human_decision IS NOT NULL AS has_human_decision, a.pending_target->>'surface' AS target_surface, a.policy_version_id IS NOT NULL AS has_policy
      FROM rora_posts p JOIN media_admissions a ON a.subject_id = lower(p.metadata->'showcase'->>'coverResourceId')
     WHERE p.id = ANY($1) ORDER BY p.id, a.admitted_at`, [WORKS]);
  r.W1_jobs = await q("W-1 screening jobs for those admissions", `
    SELECT p.id AS work_id, j.status, j.attempts, j.available_at, j.claimed_at, j.updated_at, j.created_at, left(coalesce(j.last_error, ''), 80) AS last_error_head,
           (SELECT array_agg(k) FROM jsonb_object_keys(coalesce(j.result, '{}'::jsonb)) k) AS result_keys
      FROM rora_posts p JOIN media_admissions a ON a.subject_id = lower(p.metadata->'showcase'->>'coverResourceId')
      JOIN moderation_media_jobs j ON j.admission_id = a.id WHERE p.id = ANY($1) ORDER BY p.id, j.created_at`, [WORKS]);
  r.S16_visual_admissions = await q("S16 design-visual admissions since 24 Oct by state", `
    SELECT subject_type, state, hold_reason, count(*)::int AS n, min(admitted_at) AS first, max(admitted_at) AS last
      FROM media_admissions WHERE subject_type = 'verse_visual' AND admitted_at >= '2026-10-24' GROUP BY 1, 2, 3 ORDER BY 1, 2`);
  r.S16_admission_states = await q("S16 all admissions by subject type and state (last 14 days)", `
    SELECT subject_type, state, count(*)::int AS n, max(admitted_at) AS last_admitted, max(decided_at) AS last_decided, max(released_at) AS last_released
      FROM media_admissions WHERE admitted_at > now() - interval '14 days' GROUP BY 1, 2 ORDER BY 1, 2`);
  r.S16_releases_daily = await q("S16 releases and refusals per day (14 days)", `
    SELECT date_trunc('day', coalesce(released_at, decided_at)) AS day, state, count(*)::int AS n FROM media_admissions
     WHERE coalesce(released_at, decided_at) > now() - interval '14 days' AND state IN ('released','refused','awaiting_review','cancelled','superseded')
     GROUP BY 1, 2 ORDER BY 1 DESC, 2`);
  r.S16_jobs = await q("S16 admission screening jobs by status", `
    SELECT status, count(*)::int AS n, min(available_at) AS oldest_available, max(claimed_at) AS last_claimed, max(updated_at) AS last_updated, max(attempts) AS max_attempts
      FROM moderation_media_jobs WHERE admission_id IS NOT NULL GROUP BY 1 ORDER BY 1`);
  r.S16_job_errors = await q("S16 recent job error heads (operational, 14 days)", `
    SELECT left(coalesce(last_error, ''), 60) AS error_head, status, count(*)::int AS n, max(updated_at) AS last
      FROM moderation_media_jobs WHERE admission_id IS NOT NULL AND updated_at > now() - interval '14 days' AND last_error IS NOT NULL
     GROUP BY 1, 2 ORDER BY n DESC LIMIT 12`);

  r.S17_studio = await q("S17 Design Studio flag per live Reader/Hub/Showcase Verse", `
    SELECT v.verse_id, v.compiled_payload->'manifest'->'recipe'->>'key' AS recipe, (ri.runtime_flags ? 'designStudio') AS studio_flag,
           ri.runtime_flags->'designStudio'->>'status' AS studio_status
      FROM verses v LEFT JOIN verse_recipe_instances ri ON ri.verse_id = v.verse_id AND ri.status = 'active'
     WHERE v.status = 'active' AND v.compiled_payload->'manifest'->'recipe'->>'key' IN ('reader','channel_hub','showcase_wall') ORDER BY v.verse_id`);
  r.S22_measures = await q("S22 per-work measures that hold data (aggregates)", `
    SELECT CASE WHEN p.metadata ? 'showcase' THEN 'showcase' WHEN p.metadata ? 'reader' THEN 'reader' END AS kind, count(*)::int AS works,
           count(*) FILTER (WHERE p.view_count > 0)::int AS with_views, count(*) FILTER (WHERE p.save_count > 0)::int AS with_saves,
           count(*) FILTER (WHERE p.like_count > 0)::int AS with_likes, coalesce(sum(p.view_count), 0)::bigint AS views
      FROM rora_posts p WHERE p.metadata ? 'showcase' OR p.metadata ? 'reader' GROUP BY 1 ORDER BY 1`);
  r.S22_view_rows = await q("S22 rora_post_views rows for Reader/Showcase works", `
    SELECT count(*)::int AS n FROM rora_post_views pv JOIN rora_posts p ON p.id = pv.post_id WHERE p.metadata ? 'showcase' OR p.metadata ? 'reader'`);
  r.S25_managed_in_library = await q("S25 managed images among active resources", `
    SELECT res.verse_id, res.metadata->>'authority' AS authority, res.resource_type, count(*)::int AS n FROM verse_resources res
     WHERE res.status = 'active' AND (res.metadata->>'authority' IN ('gallery_showcase.work','channel_hub.profile','verse_creation_visual')
        OR res.title IN ('Showcase work image','Verse hero image','Profile avatar','Profile banner')) GROUP BY 1, 2, 3 ORDER BY 1, 2`);
  r.S26_drift = await q("S26 drift entries per Verse (top 30)", `
    SELECT verse_id, count(*)::int AS n, min(created_at) AS first, max(created_at) AS last FROM verse_owner_audit_events
     WHERE action_type = 'owner.recipe.drift.detected' OR summary LIKE 'Recipe drift detected%' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`);
  r.S26_drift_shape = await q("S26 one drift entry per recipe: metadata keys and sizes", `
    SELECT DISTINCT ON (ri.recipe_key) ri.recipe_key, e.verse_id, e.created_at,
           (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(coalesce(e.metadata, '{}'::jsonb)) k) AS metadata_keys,
           (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(CASE WHEN jsonb_typeof(e.after_state) = 'object' THEN e.after_state ELSE '{}'::jsonb END) k) AS after_keys,
           jsonb_array_length(CASE WHEN jsonb_typeof(e.after_state->'missingRooms') = 'array' THEN e.after_state->'missingRooms' ELSE '[]'::jsonb END) AS missing_rooms,
           jsonb_array_length(CASE WHEN jsonb_typeof(e.after_state->'missingChannels') = 'array' THEN e.after_state->'missingChannels' ELSE '[]'::jsonb END) AS missing_channels,
           e.after_state->>'reason' AS reason
      FROM verse_owner_audit_events e JOIN verse_recipe_instances ri ON ri.verse_id = e.verse_id AND ri.status = 'active'
     WHERE e.action_type = 'owner.recipe.drift.detected' ORDER BY ri.recipe_key, e.created_at DESC`);
  r.S26_drift_state = await q("S26 recorded drift_state on instances (keys only)", `
    SELECT ri.recipe_key, count(*)::int AS instances, count(*) FILTER (WHERE ri.drift_state IS NOT NULL AND ri.drift_state <> '{}'::jsonb)::int AS with_drift
      FROM verse_recipe_instances ri WHERE ri.status = 'active' GROUP BY 1 ORDER BY 1`);
  r.S27_starter_notes = await q("S27 resources older than 1 Aug in the four Showcase Verses", `
    SELECT res.verse_id, res.resource_type, res.created_at, res.created_by_user_id IS NULL AS no_creator,
           res.created_by_user_id = v.owner_user_id AS by_owner,
           (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(coalesce(res.metadata, '{}'::jsonb)) k) AS metadata_keys,
           res.metadata->>'origin' AS origin, res.metadata->>'packKey' AS pack_key, res.metadata->>'seed' AS seed,
           CASE WHEN res.created_by_user_id IS NULL OR res.metadata ? 'seed' OR res.metadata ? 'packKey' OR res.metadata->>'origin' IS NOT NULL
                THEN res.title ELSE '[' || length(res.title) || ' chars]' END AS title_if_seeded
      FROM verse_resources res JOIN verses v ON v.verse_id = res.verse_id
     WHERE res.verse_id = ANY($1) AND res.created_at < '2026-08-01' ORDER BY res.verse_id, res.created_at`, [KNOWN]);
  return r;
});
fs.writeFileSync("/tmp/b6s2r2/o16/bundle.json", JSON.stringify(out, (k, v) => (typeof v === "bigint" ? Number(v) : v), 1));
const summary = Object.fromEntries(Object.entries(out.result).map(([k, v]) => [k, v.ok ? `${v.rowCount} rows` : `ERROR ${v.code} ${v.message}`]));
console.log(JSON.stringify({ startedAt: out.startedAt, readOnly: out.readOnly, summary }, null, 1));
