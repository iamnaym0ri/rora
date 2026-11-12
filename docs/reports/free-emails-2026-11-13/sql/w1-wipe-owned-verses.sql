-- Free-emails brief (owner, 12 Nov 2026), write W1: wipe every Verse that accounts 28 and 30 own (and the Verses of
-- the deleted E4 holder, which step 0 found with no other users in them), keeping 28 and 30 themselves.
--
-- Rora has no standalone Verse deletion path, and Config Core history (verse_configs -> verse_config_revisions,
-- verse_events) is append-only by design (variant_config_reject_mutation) and FK-restricts a Verse delete. So:
--   * a Verse WITHOUT Config Core history is deleted outright;
--   * a Verse WITH it is erased in place, the disposition Rora's own account erasure gives an owner's Verses
--     (finalize_deleted_owner_verses): owner detached, archived, compiled payload and governance cleared (a canonical
--     builder stays frozen, as the purge leaves it), and its slug released as erased-<id>. Its immutable config
--     history is the only thing left.
--   In both cases every member, persona, post (with comments, likes, shares, views, saves), chat room, channel and
--   message, Channel Hub stage/attachment/receipt, DM thread among its personas, resource, prompt, cadence, invite,
--   join request, publication, analytics row (by id, by slug and by verse:<id>), search entry and Hub favourite goes.
--   Media: deleting a referencing row lets the media index enqueue the object for cleanup (media_object_cleanup, the
--   worker removes bytes no other reference holds); the pre-registry resource and Channel Hub bytes are removed after
--   commit by the operator's container step through removeFencedMediaObject, which keeps anything still referenced and
--   refuses anything under a safety, child-safety or copyright hold.
--   Kept on purpose: moderation, child-safety and legal records, audit trails, account lifecycle notices.
-- Guards: only the listed Verse ids; each still owned by 28 or 30, or already ownerless (the E4 holder's, detached by
-- its account erasure); none predefined; neither 28 nor 30 under a child-safety legal hold. Re-run safe.
-- psql -v ON_ERROR_STOP=1 [-v verse_ids='{...}'] -f w1-wipe-owned-verses.sql
\if :{?verse_ids}
\else
\set verse_ids '{137,138,140,145,151,152,153,154,158,159,161,162,163,164,183,189,190,195,200,207,208,209,210,211,212,213,214,215,236,237,295,296,298,299,300,301,302,303,306,307,308,309,313,314,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,238,239,240,241,242,291,292,293,294}'
\endif
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:28', 0)), pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:30', 0));
CREATE TEMP TABLE w1_v ON COMMIT DROP AS
  SELECT v.verse_id::bigint AS id, v.slug, v.owner_user_id, v.is_predefined,
         EXISTS (SELECT 1 FROM public.verse_configs c WHERE c.verse_id = v.verse_id)
      OR EXISTS (SELECT 1 FROM public.verse_events e WHERE e.verse_id = v.verse_id) AS has_history,
         EXISTS (SELECT 1 FROM public.verse_configs c WHERE c.verse_id = v.verse_id AND c.config_authority = 'canonical') AS canonical
    FROM public.verses v WHERE v.verse_id = ANY (:'verse_ids'::bigint[]) AND v.slug NOT LIKE 'erased-%';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM w1_v WHERE is_predefined) THEN RAISE EXCEPTION 'free_emails_w1_predefined'; END IF;
  IF EXISTS (SELECT 1 FROM w1_v WHERE owner_user_id IS NOT NULL AND owner_user_id NOT IN (28, 30)) THEN RAISE EXCEPTION 'free_emails_w1_foreign_owner'; END IF;
  IF public.account_child_safety_hold_v1(28) IS NOT NULL OR public.account_child_safety_hold_v1(30) IS NOT NULL THEN RAISE EXCEPTION 'free_emails_w1_legal_hold'; END IF;
END $$;
CREATE TEMP TABLE w1_subs ON COMMIT DROP AS SELECT id FROM public.verse_sub_accounts WHERE verse_id IN (SELECT id FROM w1_v);
CREATE TEMP TABLE w1_posts ON COMMIT DROP AS SELECT id FROM public.rora_posts
  WHERE verse_id IN (SELECT id::text FROM w1_v) OR verse_subaccount_id IN (SELECT id FROM w1_subs);
CREATE TEMP TABLE w1_rooms ON COMMIT DROP AS SELECT id FROM public.verse_chat_rooms WHERE verse_id IN (SELECT id FROM w1_v);
CREATE TEMP TABLE w1_channels ON COMMIT DROP AS SELECT id FROM public.verse_chat_channels WHERE verse_id IN (SELECT id FROM w1_v) OR room_id IN (SELECT id FROM w1_rooms);
CREATE TEMP TABLE w1_msgs ON COMMIT DROP AS SELECT id FROM public.verse_chat_messages
  WHERE channel_id IN (SELECT id FROM w1_channels) OR room_id IN (SELECT id FROM w1_rooms) OR sender_subaccount_id IN (SELECT id FROM w1_subs);
CREATE TEMP TABLE w1_stages ON COMMIT DROP AS SELECT id FROM public.channel_hub_attachment_stages
  WHERE verse_id IN (SELECT id FROM w1_v) OR sender_subaccount_id IN (SELECT id FROM w1_subs) OR channel_id IN (SELECT id FROM w1_channels)
     OR room_id IN (SELECT id FROM w1_rooms) OR committed_message_id IN (SELECT id FROM w1_msgs);
CREATE TEMP TABLE w1_threads ON COMMIT DROP AS SELECT DISTINCT t.id FROM public.dm_threads t
  WHERE t.created_by_subaccount_id IN (SELECT id FROM w1_subs) OR EXISTS (SELECT 1 FROM public.dm_members m WHERE m.thread_id = t.id AND m.subaccount_id IN (SELECT id FROM w1_subs));
CREATE TEMP TABLE w1_boards ON COMMIT DROP AS SELECT id FROM public.verse_boards WHERE subaccount_id IN (SELECT id FROM w1_subs);
CREATE TEMP TABLE w1_report (step text, n bigint) ON COMMIT DROP;
CREATE FUNCTION pg_temp.w1(step text, n bigint) RETURNS void LANGUAGE sql AS $$ INSERT INTO w1_report VALUES (step, n) $$;
SELECT pg_temp.w1('verses_hard_delete', count(*) FILTER (WHERE NOT has_history)), pg_temp.w1('verses_erase_in_place', count(*) FILTER (WHERE has_history)),
       pg_temp.w1('personas', (SELECT count(*) FROM w1_subs)), pg_temp.w1('posts', (SELECT count(*) FROM w1_posts)),
       pg_temp.w1('chat_messages', (SELECT count(*) FROM w1_msgs)), pg_temp.w1('hub_stages', (SELECT count(*) FROM w1_stages)),
       pg_temp.w1('dm_threads', (SELECT count(*) FROM w1_threads)) FROM w1_v;

-- 1. Channel Hub (restricts channels, rooms, messages and personas). Receipts leave their own tombstones.
DELETE FROM public.channel_hub_send_receipts WHERE verse_id IN (SELECT id FROM w1_v) OR sender_subaccount_id IN (SELECT id FROM w1_subs)
  OR message_id IN (SELECT id FROM w1_msgs) OR attachment_stage_id IN (SELECT id FROM w1_stages) OR channel_id IN (SELECT id FROM w1_channels) OR room_id IN (SELECT id FROM w1_rooms);
DELETE FROM public.channel_hub_message_attachments WHERE message_id IN (SELECT id FROM w1_msgs) OR stage_id IN (SELECT id FROM w1_stages);
DELETE FROM public.channel_hub_attachment_stages WHERE id IN (SELECT id FROM w1_stages);
DELETE FROM public.channel_hub_send_receipt_tombstones WHERE verse_id IN (SELECT id FROM w1_v);
-- 2. Chat.
UPDATE public.verse_chat_messages SET reply_to_message_id = NULL WHERE reply_to_message_id IN (SELECT id FROM w1_msgs) AND id NOT IN (SELECT id FROM w1_msgs);
DELETE FROM public.verse_chat_messages WHERE id IN (SELECT id FROM w1_msgs);
DELETE FROM public.verse_chat_memberships WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_chat_presence WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_chat_room_members WHERE room_id IN (SELECT id FROM w1_rooms);
DELETE FROM public.verse_chat_channel_reads WHERE verse_id IN (SELECT id FROM w1_v) OR channel_id IN (SELECT id FROM w1_channels);
DELETE FROM public.verse_chat_channels WHERE id IN (SELECT id FROM w1_channels);
DELETE FROM public.verse_chat_rooms WHERE id IN (SELECT id FROM w1_rooms);
-- 3. DM threads among this Verse's personas (rora_delete_user_dependents' order).
UPDATE public.dm_messages SET reply_to_message_id = NULL WHERE reply_to_message_id IN (SELECT id FROM public.dm_messages WHERE thread_id IN (SELECT id FROM w1_threads) OR sender_subaccount_id IN (SELECT id FROM w1_subs));
UPDATE public.dm_threads SET last_sender_subaccount_id = NULL WHERE last_sender_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.dm_messages WHERE thread_id IN (SELECT id FROM w1_threads) OR sender_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.dm_members WHERE thread_id IN (SELECT id FROM w1_threads) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.dm_threads WHERE id IN (SELECT id FROM w1_threads);
DELETE FROM public.verse_dm_operation_receipts WHERE verse_id IN (SELECT id FROM w1_v) OR sender_subaccount_id IN (SELECT id FROM w1_subs) OR thread_id::text IN (SELECT id::text FROM w1_threads);
-- 4. Posts and persona dependents (rora_delete_user_dependents / purge_account_database_v2, scoped to these Verses).
DELETE FROM public.saved_content WHERE (content_id IN (SELECT id::text FROM w1_posts) AND content_type IN ('main_post', 'main_tweet'))
  OR source_subaccount_id IN (SELECT id FROM w1_subs) OR source_verse_key IN (SELECT 'verse:' || id FROM w1_v) OR source_verse_key IN (SELECT slug FROM w1_v);
DELETE FROM public.verse_feed_post_features WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_embedding_jobs WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_feed_impressions WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_explore_engagement_tripwire WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_taste_update_tripwire WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_text_post_operations WHERE post_id IN (SELECT id FROM w1_posts) OR verse_id IN (SELECT id::text FROM w1_v);
DELETE FROM public.verse_feed_events WHERE subaccount_id IN (SELECT id FROM w1_subs) OR post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_feed_user_profiles WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_board_items WHERE board_id IN (SELECT id FROM w1_boards) OR post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_boards WHERE id IN (SELECT id FROM w1_boards);
DELETE FROM public.rora_post_likes WHERE post_id IN (SELECT id FROM w1_posts) OR verse_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.rora_post_shares WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.rora_post_views WHERE post_id IN (SELECT id FROM w1_posts);
DELETE FROM public.rora_comments WHERE post_id IN (SELECT id FROM w1_posts) OR verse_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.rora_posts WHERE id IN (SELECT id FROM w1_posts);
DELETE FROM public.verse_search_history WHERE sub_acc_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_activity_events WHERE recipient_sub_acc_id IN (SELECT id FROM w1_subs) OR actor_sub_acc_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_seed_asset_events WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_tracker_snapshots WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.call_participants WHERE subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.call_sessions WHERE creator_subaccount_id IN (SELECT id FROM w1_subs) OR verse_key IN (SELECT slug FROM w1_v) OR verse_key IN (SELECT 'verse:' || id FROM w1_v);
DELETE FROM public.self_verse_interest_profiles WHERE verse_id IN (SELECT id FROM w1_v) OR viewer_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.self_verse_signal_events WHERE verse_id IN (SELECT id FROM w1_v) OR viewer_subaccount_id IN (SELECT id FROM w1_subs);
-- 5. Verse-scoped rows with no FK (by Verse id).
DELETE FROM public.verse_hearth_drops WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_hearth_pins WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_open_hours_streaks WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_presence_traces WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_prompt_response_reactions WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_prompt_responses WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_open_hours_featured_responses WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_prompts WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_cadence_runs WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_cadences WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_resource_links WHERE verse_id IN (SELECT id FROM w1_v) OR resource_id IN (SELECT id FROM public.verse_resources WHERE verse_id IN (SELECT id FROM w1_v));
UPDATE public.verse_resource_links SET created_by_subaccount_id = NULL WHERE created_by_subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_resources WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_resource_import_runs WHERE target_verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_service_results WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_service_taps WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_service_bindings WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_setup_tasks WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_ambient_state WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_channel_access_requests WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_channel_pins WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_dismissed_suggestions WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_operational_events WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_operational_rollups WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.self_verse_media_clusters WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.self_verse_target_feature_jobs WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.self_verse_target_features WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.self_verse_target_signal_stats WHERE verse_id IN (SELECT id FROM w1_v);
UPDATE public.intelligence_runs SET replaces_verse_id = NULL WHERE replaces_verse_id IN (SELECT id FROM w1_v);
-- 6. Analytics and Hub/search entries keyed by slug or verse:<id>.
DELETE FROM public.verse_hub_events WHERE verse_key IN (SELECT slug FROM w1_v) OR verse_key IN (SELECT 'verse:' || id FROM w1_v);
DELETE FROM public.user_verse_activity_events WHERE verse_key IN (SELECT slug FROM w1_v) OR verse_key IN (SELECT 'verse:' || id FROM w1_v);
DELETE FROM public.verse_global_stats_daily WHERE verse_key IN (SELECT slug FROM w1_v) OR verse_key IN (SELECT 'verse:' || id FROM w1_v);
DELETE FROM public.verse_user_verse_stats WHERE verse_key IN (SELECT slug FROM w1_v) OR verse_key IN (SELECT 'verse:' || id FROM w1_v);
DELETE FROM public.verse_pair_stats_daily WHERE verse_key_a IN (SELECT slug FROM w1_v) OR verse_key_b IN (SELECT slug FROM w1_v);
-- 7. Hub favourites, default Verse and favourite order in every account's settings.
UPDATE public.rora_main_settings s SET settings = jsonb_set(s.settings, '{verses}',
    (s.settings->'verses')
    || jsonb_build_object(
      'favouriteVerseIds', coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(coalesce(s.settings->'verses'->'favouriteVerseIds', '[]')) x
                                      WHERE NOT (x #>> '{}' IN (SELECT id::text FROM w1_v))), '[]'::jsonb),
      'favouriteVerses', coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(coalesce(s.settings->'verses'->'favouriteVerses', '[]')) x
                                      WHERE NOT (x #>> '{}' IN (SELECT slug FROM w1_v))), '[]'::jsonb),
      'favouriteVerseOrder', coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(coalesce(s.settings->'verses'->'favouriteVerseOrder', '[]')) x
                                      WHERE NOT (x #>> '{}' IN (SELECT 'verse:' || id FROM w1_v) OR x #>> '{}' IN (SELECT slug FROM w1_v))), '[]'::jsonb),
      'favouriteVerseTimestamps', coalesce((SELECT jsonb_object_agg(k, val) FROM jsonb_each(coalesce(s.settings->'verses'->'favouriteVerseTimestamps', '{}')) e(k, val)
                                      WHERE NOT (k IN (SELECT 'verse:' || id FROM w1_v) OR k IN (SELECT slug FROM w1_v) OR k IN (SELECT id::text FROM w1_v))), '{}'::jsonb))
    || CASE WHEN s.settings->'verses'->>'defaultVerseId' IN (SELECT id::text FROM w1_v) THEN jsonb_build_object('defaultVerseId', NULL) ELSE '{}'::jsonb END
    || CASE WHEN s.settings->'verses'->>'defaultVerse' IN (SELECT slug FROM w1_v) THEN jsonb_build_object('defaultVerse', 'aesthetics') ELSE '{}'::jsonb END)
 WHERE jsonb_typeof(s.settings->'verses') = 'object' AND (
       EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.settings->'verses'->'favouriteVerseIds') = 'array' THEN s.settings->'verses'->'favouriteVerseIds' ELSE '[]' END) x WHERE x #>> '{}' IN (SELECT id::text FROM w1_v))
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.settings->'verses'->'favouriteVerses') = 'array' THEN s.settings->'verses'->'favouriteVerses' ELSE '[]' END) x WHERE x #>> '{}' IN (SELECT slug FROM w1_v))
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.settings->'verses'->'favouriteVerseOrder') = 'array' THEN s.settings->'verses'->'favouriteVerseOrder' ELSE '[]' END) x WHERE x #>> '{}' IN (SELECT 'verse:' || id FROM w1_v) OR x #>> '{}' IN (SELECT slug FROM w1_v))
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(CASE WHEN jsonb_typeof(s.settings->'verses'->'favouriteVerseTimestamps') = 'object' THEN s.settings->'verses'->'favouriteVerseTimestamps' ELSE '{}' END) k WHERE k IN (SELECT 'verse:' || id FROM w1_v) OR k IN (SELECT slug FROM w1_v) OR k IN (SELECT id::text FROM w1_v))
    OR s.settings->'verses'->>'defaultVerseId' IN (SELECT id::text FROM w1_v)
    OR s.settings->'verses'->>'defaultVerse' IN (SELECT slug FROM w1_v));
-- 8. Personas of these Verses (their memberships, everywhere, go with them), then every membership of these Verses.
DELETE FROM public.verse_memberships WHERE verse_id IN (SELECT id FROM w1_v) OR subaccount_id IN (SELECT id FROM w1_subs);
DELETE FROM public.verse_sub_accounts WHERE id IN (SELECT id FROM w1_subs);
-- 9. The Verse's own FK children (each is ON DELETE CASCADE from verses), kept: dormancy and owner-audit records.
DELETE FROM public.audience_token_verse_grants WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.profile_verse_comments WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.profile_verse_likes WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.profile_verse_shares WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.profile_verse_publications WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_chat_channel_grants WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_content_publications WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_engagement_settings WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_invites WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_join_requests WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_member_first_join WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_platform_containment_events WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_platform_containment WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_referral_conversions WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_referrals WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_support_access_events WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_support_grants WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_support_requests WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_recipe_instances WHERE verse_id IN (SELECT id FROM w1_v);
DELETE FROM public.verse_outreach_drafts WHERE verse_id IN (SELECT id FROM w1_v);
-- 10. The Verse rows. Without Config Core history: deleted. With it: erased in place (finalize_deleted_owner_verses).
SELECT set_config('rora.lifecycle_transition', 'yes', true);
UPDATE public.verse_dormancy_records SET owner_user_id = NULL, resolved_at = coalesce(resolved_at, clock_timestamp()), resolution = coalesce(resolution, 'owner_erased')
 WHERE verse_id IN (SELECT id FROM w1_v WHERE has_history) AND resolved_at IS NULL;
DELETE FROM public.verses WHERE verse_id IN (SELECT id FROM w1_v WHERE NOT has_history);
UPDATE public.verses v SET owner_user_id = NULL, status = 'archived', compiled_payload = '{}', governance = '{}',
       builder_config = CASE WHEN w.canonical THEN v.builder_config ELSE '{}'::jsonb END, slug = 'erased-' || v.verse_id
  FROM w1_v w WHERE v.verse_id = w.id AND w.has_history;
-- What is left of these Verses, by table (every count must be 0 but the shells and their config history).
SELECT step, n FROM w1_report ORDER BY step;
SELECT 'left: verses (shells)' AS what, count(*) FROM public.verses WHERE verse_id = ANY (:'verse_ids'::bigint[]) AND slug NOT LIKE 'erased-%'
UNION ALL SELECT 'left: owned by 28/30', count(*) FROM public.verses WHERE owner_user_id IN (28, 30)
UNION ALL SELECT 'left: memberships', count(*) FROM public.verse_memberships WHERE verse_id = ANY (:'verse_ids'::bigint[])
UNION ALL SELECT 'left: personas', count(*) FROM public.verse_sub_accounts WHERE verse_id = ANY (:'verse_ids'::bigint[])
UNION ALL SELECT 'left: posts', count(*) FROM public.rora_posts WHERE verse_id IN (SELECT unnest(:'verse_ids'::bigint[])::text)
UNION ALL SELECT 'left: chat rooms', count(*) FROM public.verse_chat_rooms WHERE verse_id = ANY (:'verse_ids'::bigint[])
UNION ALL SELECT 'left: resources', count(*) FROM public.verse_resources WHERE verse_id = ANY (:'verse_ids'::bigint[])
UNION ALL SELECT 'kept: config history rows', (SELECT count(*) FROM public.verse_events WHERE verse_id = ANY (:'verse_ids'::bigint[])) + (SELECT count(*) FROM public.verse_config_revisions WHERE verse_id = ANY (:'verse_ids'::bigint[]));
-- Rehearsal by default: everything above runs and reports, then rolls back. Writing needs the typed flag
--   -v apply=wipe-28-30-verses
\if :{?apply}
\else
\set apply rehearsal
\endif
SELECT (:'apply' = 'wipe-28-30-verses') AS w1_commit \gset
\if :w1_commit
COMMIT;
\echo W1 COMMITTED
\else
ROLLBACK;
\echo W1 REHEARSAL ROLLED BACK
\endif
