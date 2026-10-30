-- PLATFORM-SWEEP 10 — least-privilege grants (PS-SEC-DB-004, PS-SEC-DB-016,
-- PS-SEC-DB-017; owner Part 4: "revoke anon/authenticated writes and the anon
-- EXECUTE no client path needs, in one reviewed grant migration"). Pre-approved
-- (A3). SENSITIVE (grants on existing tables; listed separately).
--
-- WHAT (852 table privileges on 84 tables, plus EXECUTE on 5 functions):
--   - from anon and authenticated: every direct TRUNCATE, REFERENCES and TRIGGER
--     grant on a public table (TRUNCATE is not subject to RLS);
--   - every INSERT/UPDATE/DELETE grant that no permissive policy for that role
--     (or public) and command (or ALL) backs. Every such table has RLS on, so
--     these writes are already refused: no allowed operation changes;
--   - EXECUTE from anon on the five id-taking SECURITY DEFINER membership
--     helpers (a membership oracle); authenticated and service_role keep it.
-- KEPT: policy-backed writes (identity-bound policies, and the intended anon
-- waitlist insert). service_role (BYPASSRLS; the backend's only runtime role)
-- and PUBLIC (no write grants) are not touched. No row is read or written.
-- Generated from the live read-only plan of 30 Oct
-- (docs/reports/platform-sweep-2026-10/server/evidence/catalog/r2-grants-plan*.
-- and r2-grants-generate.py).
--
-- DRIFT GUARD: refuses if a listed table is missing, or if a permissive policy
-- now backs one of the listed writes (re-plan instead).
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-30_10_least_privilege_grants.rollback.sql re-grants exactly this list.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE
  w record;
BEGIN
  FOR w IN SELECT * FROM (VALUES
    ('appeal_submissions', 'anon', 'DELETE'),
    ('appeal_submissions', 'anon', 'INSERT'),
    ('appeal_submissions', 'anon', 'UPDATE'),
    ('appeal_submissions', 'authenticated', 'DELETE'),
    ('appeal_submissions', 'authenticated', 'UPDATE'),
    ('call_participants', 'anon', 'DELETE'),
    ('call_participants', 'anon', 'INSERT'),
    ('call_participants', 'anon', 'UPDATE'),
    ('call_participants', 'authenticated', 'DELETE'),
    ('call_participants', 'authenticated', 'INSERT'),
    ('call_participants', 'authenticated', 'UPDATE'),
    ('call_sessions', 'anon', 'DELETE'),
    ('call_sessions', 'anon', 'INSERT'),
    ('call_sessions', 'anon', 'UPDATE'),
    ('call_sessions', 'authenticated', 'DELETE'),
    ('call_sessions', 'authenticated', 'INSERT'),
    ('call_sessions', 'authenticated', 'UPDATE'),
    ('connector_activity', 'anon', 'DELETE'),
    ('connector_activity', 'anon', 'INSERT'),
    ('connector_activity', 'anon', 'UPDATE'),
    ('connector_activity', 'authenticated', 'DELETE'),
    ('connector_activity', 'authenticated', 'INSERT'),
    ('connector_activity', 'authenticated', 'UPDATE'),
    ('content_reports', 'anon', 'DELETE'),
    ('content_reports', 'anon', 'INSERT'),
    ('content_reports', 'anon', 'UPDATE'),
    ('content_reports', 'authenticated', 'DELETE'),
    ('content_reports', 'authenticated', 'UPDATE'),
    ('dm_members', 'anon', 'DELETE'),
    ('dm_members', 'anon', 'INSERT'),
    ('dm_members', 'anon', 'UPDATE'),
    ('dm_members', 'authenticated', 'DELETE'),
    ('dm_members', 'authenticated', 'INSERT'),
    ('dm_members', 'authenticated', 'UPDATE'),
    ('dm_messages', 'anon', 'DELETE'),
    ('dm_messages', 'anon', 'INSERT'),
    ('dm_messages', 'anon', 'UPDATE'),
    ('dm_threads', 'anon', 'DELETE'),
    ('dm_threads', 'anon', 'INSERT'),
    ('dm_threads', 'anon', 'UPDATE'),
    ('dm_threads', 'authenticated', 'DELETE'),
    ('dm_threads', 'authenticated', 'INSERT'),
    ('dm_threads', 'authenticated', 'UPDATE'),
    ('email_verification_codes', 'anon', 'DELETE'),
    ('email_verification_codes', 'anon', 'INSERT'),
    ('email_verification_codes', 'anon', 'UPDATE'),
    ('email_verification_codes', 'authenticated', 'DELETE'),
    ('email_verification_codes', 'authenticated', 'INSERT'),
    ('email_verification_codes', 'authenticated', 'UPDATE'),
    ('feedback_submissions', 'anon', 'DELETE'),
    ('feedback_submissions', 'anon', 'INSERT'),
    ('feedback_submissions', 'anon', 'UPDATE'),
    ('feedback_submissions', 'authenticated', 'DELETE'),
    ('feedback_submissions', 'authenticated', 'UPDATE'),
    ('friend_activity_events', 'anon', 'DELETE'),
    ('friend_activity_events', 'anon', 'INSERT'),
    ('friend_activity_events', 'anon', 'UPDATE'),
    ('friend_activity_events', 'authenticated', 'DELETE'),
    ('friend_activity_events', 'authenticated', 'INSERT'),
    ('friend_activity_events', 'authenticated', 'UPDATE'),
    ('friend_content_seen', 'anon', 'DELETE'),
    ('friend_content_seen', 'anon', 'INSERT'),
    ('friend_content_seen', 'anon', 'UPDATE'),
    ('friends', 'anon', 'DELETE'),
    ('friends', 'anon', 'INSERT'),
    ('friends', 'anon', 'UPDATE'),
    ('friends', 'authenticated', 'UPDATE'),
    ('inbox_events', 'anon', 'DELETE'),
    ('inbox_events', 'anon', 'INSERT'),
    ('inbox_events', 'anon', 'UPDATE'),
    ('inbox_events', 'authenticated', 'INSERT'),
    ('main_message_participants', 'anon', 'DELETE'),
    ('main_message_participants', 'anon', 'INSERT'),
    ('main_message_participants', 'anon', 'UPDATE'),
    ('main_message_participants', 'authenticated', 'DELETE'),
    ('main_message_participants', 'authenticated', 'INSERT'),
    ('main_message_participants', 'authenticated', 'UPDATE'),
    ('main_message_threads', 'anon', 'DELETE'),
    ('main_message_threads', 'anon', 'INSERT'),
    ('main_message_threads', 'anon', 'UPDATE'),
    ('main_message_threads', 'authenticated', 'DELETE'),
    ('main_message_threads', 'authenticated', 'INSERT'),
    ('main_message_threads', 'authenticated', 'UPDATE'),
    ('main_messages', 'anon', 'DELETE'),
    ('main_messages', 'anon', 'INSERT'),
    ('main_messages', 'anon', 'UPDATE'),
    ('moderation_events', 'anon', 'INSERT'),
    ('moderation_events', 'authenticated', 'INSERT'),
    ('moderation_policy_versions', 'anon', 'DELETE'),
    ('moderation_policy_versions', 'anon', 'INSERT'),
    ('moderation_policy_versions', 'anon', 'UPDATE'),
    ('moderation_policy_versions', 'authenticated', 'DELETE'),
    ('moderation_policy_versions', 'authenticated', 'INSERT'),
    ('moderation_policy_versions', 'authenticated', 'UPDATE'),
    ('moderation_subject_state', 'anon', 'DELETE'),
    ('moderation_subject_state', 'anon', 'INSERT'),
    ('moderation_subject_state', 'anon', 'UPDATE'),
    ('moderation_subject_state', 'authenticated', 'DELETE'),
    ('moderation_subject_state', 'authenticated', 'INSERT'),
    ('moderation_subject_state', 'authenticated', 'UPDATE'),
    ('notifications', 'anon', 'DELETE'),
    ('notifications', 'anon', 'INSERT'),
    ('notifications', 'anon', 'UPDATE'),
    ('notifications', 'authenticated', 'DELETE'),
    ('notifications', 'authenticated', 'INSERT'),
    ('oauth_identities', 'anon', 'DELETE'),
    ('oauth_identities', 'anon', 'INSERT'),
    ('oauth_identities', 'anon', 'UPDATE'),
    ('oauth_identities', 'authenticated', 'INSERT'),
    ('oauth_identities', 'authenticated', 'UPDATE'),
    ('pending_signups', 'anon', 'DELETE'),
    ('pending_signups', 'anon', 'INSERT'),
    ('pending_signups', 'anon', 'UPDATE'),
    ('pending_signups', 'authenticated', 'DELETE'),
    ('pending_signups', 'authenticated', 'INSERT'),
    ('pending_signups', 'authenticated', 'UPDATE'),
    ('platform_emergency_state', 'anon', 'DELETE'),
    ('platform_emergency_state', 'anon', 'INSERT'),
    ('platform_emergency_state', 'anon', 'UPDATE'),
    ('platform_emergency_state', 'authenticated', 'DELETE'),
    ('platform_emergency_state', 'authenticated', 'INSERT'),
    ('platform_emergency_state', 'authenticated', 'UPDATE'),
    ('privileged_execution_intents', 'anon', 'DELETE'),
    ('privileged_execution_intents', 'anon', 'INSERT'),
    ('privileged_execution_intents', 'anon', 'UPDATE'),
    ('privileged_execution_intents', 'authenticated', 'DELETE'),
    ('privileged_execution_intents', 'authenticated', 'INSERT'),
    ('privileged_execution_intents', 'authenticated', 'UPDATE'),
    ('privileged_sessions', 'anon', 'DELETE'),
    ('privileged_sessions', 'anon', 'INSERT'),
    ('privileged_sessions', 'anon', 'UPDATE'),
    ('privileged_sessions', 'authenticated', 'DELETE'),
    ('privileged_sessions', 'authenticated', 'INSERT'),
    ('privileged_sessions', 'authenticated', 'UPDATE'),
    ('rora', 'anon', 'DELETE'),
    ('rora', 'anon', 'INSERT'),
    ('rora', 'anon', 'UPDATE'),
    ('rora', 'authenticated', 'DELETE'),
    ('rora', 'authenticated', 'INSERT'),
    ('rora_comments', 'anon', 'DELETE'),
    ('rora_comments', 'anon', 'INSERT'),
    ('rora_comments', 'anon', 'UPDATE'),
    ('rora_main_settings', 'anon', 'DELETE'),
    ('rora_main_settings', 'anon', 'INSERT'),
    ('rora_main_settings', 'anon', 'UPDATE'),
    ('rora_main_settings', 'authenticated', 'DELETE'),
    ('rora_post_likes', 'anon', 'DELETE'),
    ('rora_post_likes', 'anon', 'INSERT'),
    ('rora_post_likes', 'anon', 'UPDATE'),
    ('rora_post_likes', 'authenticated', 'UPDATE'),
    ('rora_post_shares', 'anon', 'DELETE'),
    ('rora_post_shares', 'anon', 'INSERT'),
    ('rora_post_shares', 'anon', 'UPDATE'),
    ('rora_post_shares', 'authenticated', 'UPDATE'),
    ('rora_post_views', 'anon', 'DELETE'),
    ('rora_post_views', 'anon', 'INSERT'),
    ('rora_post_views', 'anon', 'UPDATE'),
    ('rora_post_views', 'authenticated', 'DELETE'),
    ('rora_post_views', 'authenticated', 'UPDATE'),
    ('rora_posts', 'anon', 'DELETE'),
    ('rora_posts', 'anon', 'INSERT'),
    ('rora_posts', 'anon', 'UPDATE'),
    ('rora_support_service_policies', 'anon', 'DELETE'),
    ('rora_support_service_policies', 'anon', 'INSERT'),
    ('rora_support_service_policies', 'anon', 'UPDATE'),
    ('rora_support_service_policies', 'authenticated', 'DELETE'),
    ('rora_support_service_policies', 'authenticated', 'INSERT'),
    ('rora_support_service_policies', 'authenticated', 'UPDATE'),
    ('saved_content', 'anon', 'DELETE'),
    ('saved_content', 'anon', 'INSERT'),
    ('saved_content', 'anon', 'UPDATE'),
    ('saved_content', 'authenticated', 'UPDATE'),
    ('self_verse_interest_profiles', 'anon', 'DELETE'),
    ('self_verse_interest_profiles', 'anon', 'INSERT'),
    ('self_verse_interest_profiles', 'anon', 'UPDATE'),
    ('self_verse_interest_profiles', 'authenticated', 'DELETE'),
    ('self_verse_interest_profiles', 'authenticated', 'INSERT'),
    ('self_verse_interest_profiles', 'authenticated', 'UPDATE'),
    ('self_verse_media_clusters', 'anon', 'DELETE'),
    ('self_verse_media_clusters', 'anon', 'INSERT'),
    ('self_verse_media_clusters', 'anon', 'UPDATE'),
    ('self_verse_media_clusters', 'authenticated', 'DELETE'),
    ('self_verse_media_clusters', 'authenticated', 'INSERT'),
    ('self_verse_media_clusters', 'authenticated', 'UPDATE'),
    ('self_verse_signal_events', 'anon', 'DELETE'),
    ('self_verse_signal_events', 'anon', 'INSERT'),
    ('self_verse_signal_events', 'anon', 'UPDATE'),
    ('self_verse_signal_events', 'authenticated', 'DELETE'),
    ('self_verse_signal_events', 'authenticated', 'INSERT'),
    ('self_verse_signal_events', 'authenticated', 'UPDATE'),
    ('self_verse_target_feature_jobs', 'anon', 'DELETE'),
    ('self_verse_target_feature_jobs', 'anon', 'INSERT'),
    ('self_verse_target_feature_jobs', 'anon', 'UPDATE'),
    ('self_verse_target_feature_jobs', 'authenticated', 'DELETE'),
    ('self_verse_target_feature_jobs', 'authenticated', 'INSERT'),
    ('self_verse_target_feature_jobs', 'authenticated', 'UPDATE'),
    ('self_verse_target_features', 'anon', 'DELETE'),
    ('self_verse_target_features', 'anon', 'INSERT'),
    ('self_verse_target_features', 'anon', 'UPDATE'),
    ('self_verse_target_features', 'authenticated', 'DELETE'),
    ('self_verse_target_features', 'authenticated', 'INSERT'),
    ('self_verse_target_features', 'authenticated', 'UPDATE'),
    ('self_verse_target_signal_stats', 'anon', 'DELETE'),
    ('self_verse_target_signal_stats', 'anon', 'INSERT'),
    ('self_verse_target_signal_stats', 'anon', 'UPDATE'),
    ('self_verse_target_signal_stats', 'authenticated', 'DELETE'),
    ('self_verse_target_signal_stats', 'authenticated', 'INSERT'),
    ('self_verse_target_signal_stats', 'authenticated', 'UPDATE'),
    ('user_blocks', 'anon', 'DELETE'),
    ('user_blocks', 'anon', 'INSERT'),
    ('user_blocks', 'anon', 'UPDATE'),
    ('user_blocks', 'authenticated', 'UPDATE'),
    ('user_case_notes', 'anon', 'DELETE'),
    ('user_case_notes', 'anon', 'INSERT'),
    ('user_case_notes', 'anon', 'UPDATE'),
    ('user_connectors', 'anon', 'DELETE'),
    ('user_connectors', 'anon', 'INSERT'),
    ('user_connectors', 'anon', 'UPDATE'),
    ('user_connectors', 'authenticated', 'INSERT'),
    ('user_connectors', 'authenticated', 'UPDATE'),
    ('user_presence', 'anon', 'DELETE'),
    ('user_presence', 'anon', 'INSERT'),
    ('user_presence', 'anon', 'UPDATE'),
    ('user_presence', 'authenticated', 'DELETE'),
    ('user_profiles', 'anon', 'DELETE'),
    ('user_profiles', 'anon', 'INSERT'),
    ('user_profiles', 'anon', 'UPDATE'),
    ('user_profiles', 'authenticated', 'DELETE'),
    ('user_profiles', 'authenticated', 'INSERT'),
    ('user_verse_activity_events', 'anon', 'DELETE'),
    ('user_verse_activity_events', 'anon', 'INSERT'),
    ('user_verse_activity_events', 'anon', 'UPDATE'),
    ('user_verse_activity_events', 'authenticated', 'DELETE'),
    ('user_verse_activity_events', 'authenticated', 'INSERT'),
    ('user_verse_activity_events', 'authenticated', 'UPDATE'),
    ('verse_activity_events', 'anon', 'DELETE'),
    ('verse_activity_events', 'anon', 'INSERT'),
    ('verse_activity_events', 'anon', 'UPDATE'),
    ('verse_activity_events', 'authenticated', 'DELETE'),
    ('verse_activity_events', 'authenticated', 'UPDATE'),
    ('verse_board_items', 'anon', 'DELETE'),
    ('verse_board_items', 'anon', 'INSERT'),
    ('verse_board_items', 'anon', 'UPDATE'),
    ('verse_board_items', 'authenticated', 'UPDATE'),
    ('verse_boards', 'anon', 'DELETE'),
    ('verse_boards', 'anon', 'INSERT'),
    ('verse_boards', 'anon', 'UPDATE'),
    ('verse_channel_access_requests', 'anon', 'DELETE'),
    ('verse_channel_access_requests', 'authenticated', 'DELETE'),
    ('verse_chat_memberships', 'anon', 'DELETE'),
    ('verse_chat_memberships', 'anon', 'INSERT'),
    ('verse_chat_memberships', 'anon', 'UPDATE'),
    ('verse_chat_memberships', 'authenticated', 'DELETE'),
    ('verse_chat_memberships', 'authenticated', 'INSERT'),
    ('verse_chat_memberships', 'authenticated', 'UPDATE'),
    ('verse_chat_messages', 'anon', 'DELETE'),
    ('verse_chat_messages', 'anon', 'INSERT'),
    ('verse_chat_messages', 'anon', 'UPDATE'),
    ('verse_chat_presence', 'anon', 'DELETE'),
    ('verse_chat_presence', 'anon', 'INSERT'),
    ('verse_chat_presence', 'anon', 'UPDATE'),
    ('verse_chat_presence', 'authenticated', 'DELETE'),
    ('verse_chat_presence', 'authenticated', 'INSERT'),
    ('verse_chat_presence', 'authenticated', 'UPDATE'),
    ('verse_feed_events', 'anon', 'DELETE'),
    ('verse_feed_events', 'anon', 'INSERT'),
    ('verse_feed_events', 'anon', 'UPDATE'),
    ('verse_feed_events', 'authenticated', 'DELETE'),
    ('verse_feed_events', 'authenticated', 'UPDATE'),
    ('verse_feed_user_profiles', 'anon', 'DELETE'),
    ('verse_feed_user_profiles', 'anon', 'INSERT'),
    ('verse_feed_user_profiles', 'anon', 'UPDATE'),
    ('verse_feed_user_profiles', 'authenticated', 'DELETE'),
    ('verse_hub_events', 'anon', 'DELETE'),
    ('verse_hub_events', 'anon', 'INSERT'),
    ('verse_hub_events', 'anon', 'UPDATE'),
    ('verse_hub_events', 'authenticated', 'DELETE'),
    ('verse_hub_events', 'authenticated', 'INSERT'),
    ('verse_hub_events', 'authenticated', 'UPDATE'),
    ('verse_invites', 'anon', 'INSERT'),
    ('verse_invites', 'anon', 'UPDATE'),
    ('verse_likes', 'anon', 'DELETE'),
    ('verse_likes', 'anon', 'INSERT'),
    ('verse_likes', 'anon', 'UPDATE'),
    ('verse_memberships', 'anon', 'DELETE'),
    ('verse_memberships', 'anon', 'INSERT'),
    ('verse_memberships', 'anon', 'UPDATE'),
    ('verse_memberships', 'authenticated', 'DELETE'),
    ('verse_owner_audit_events', 'anon', 'DELETE'),
    ('verse_owner_audit_events', 'anon', 'INSERT'),
    ('verse_owner_audit_events', 'anon', 'UPDATE'),
    ('verse_owner_audit_events', 'authenticated', 'DELETE'),
    ('verse_owner_audit_events', 'authenticated', 'INSERT'),
    ('verse_owner_audit_events', 'authenticated', 'UPDATE'),
    ('verse_search_history', 'anon', 'DELETE'),
    ('verse_search_history', 'anon', 'INSERT'),
    ('verse_search_history', 'anon', 'UPDATE'),
    ('verse_search_history', 'authenticated', 'UPDATE'),
    ('verse_seed_asset_events', 'anon', 'DELETE'),
    ('verse_seed_asset_events', 'anon', 'INSERT'),
    ('verse_seed_asset_events', 'anon', 'UPDATE'),
    ('verse_seed_asset_events', 'authenticated', 'DELETE'),
    ('verse_seed_asset_events', 'authenticated', 'UPDATE'),
    ('verse_seed_asset_features', 'anon', 'DELETE'),
    ('verse_seed_asset_features', 'anon', 'INSERT'),
    ('verse_seed_asset_features', 'anon', 'UPDATE'),
    ('verse_seed_asset_features', 'authenticated', 'DELETE'),
    ('verse_seed_asset_features', 'authenticated', 'INSERT'),
    ('verse_seed_asset_features', 'authenticated', 'UPDATE'),
    ('verse_seed_assets', 'anon', 'DELETE'),
    ('verse_seed_assets', 'anon', 'INSERT'),
    ('verse_seed_assets', 'anon', 'UPDATE'),
    ('verse_seed_assets', 'authenticated', 'DELETE'),
    ('verse_seed_assets', 'authenticated', 'INSERT'),
    ('verse_seed_assets', 'authenticated', 'UPDATE'),
    ('verse_seed_fetch_state', 'anon', 'DELETE'),
    ('verse_seed_fetch_state', 'anon', 'INSERT'),
    ('verse_seed_fetch_state', 'anon', 'UPDATE'),
    ('verse_seed_fetch_state', 'authenticated', 'DELETE'),
    ('verse_seed_fetch_state', 'authenticated', 'INSERT'),
    ('verse_seed_fetch_state', 'authenticated', 'UPDATE'),
    ('verse_settings', 'anon', 'DELETE'),
    ('verse_settings', 'anon', 'INSERT'),
    ('verse_settings', 'anon', 'UPDATE'),
    ('verse_sub_accounts', 'anon', 'DELETE'),
    ('verse_sub_accounts', 'anon', 'INSERT'),
    ('verse_sub_accounts', 'anon', 'UPDATE'),
    ('verse_sub_accounts', 'authenticated', 'DELETE'),
    ('verse_user_settings', 'anon', 'DELETE'),
    ('verse_user_settings', 'anon', 'INSERT'),
    ('verse_user_settings', 'anon', 'UPDATE'),
    ('verse_user_settings', 'authenticated', 'DELETE'),
    ('verse_user_tag_weights', 'anon', 'DELETE'),
    ('verse_user_tag_weights', 'anon', 'INSERT'),
    ('verse_user_tag_weights', 'anon', 'UPDATE'),
    ('verse_user_verse_stats', 'anon', 'DELETE'),
    ('verse_user_verse_stats', 'anon', 'INSERT'),
    ('verse_user_verse_stats', 'anon', 'UPDATE'),
    ('verse_user_verse_stats', 'authenticated', 'DELETE'),
    ('verse_user_verse_stats', 'authenticated', 'INSERT'),
    ('verse_user_verse_stats', 'authenticated', 'UPDATE'),
    ('verses', 'anon', 'DELETE'),
    ('verses', 'anon', 'INSERT'),
    ('verses', 'anon', 'UPDATE'),
    ('verses', 'authenticated', 'DELETE'),
    ('waitlist_signups', 'anon', 'DELETE'),
    ('waitlist_signups', 'anon', 'UPDATE'),
    ('waitlist_signups', 'authenticated', 'DELETE'),
    ('waitlist_signups', 'authenticated', 'INSERT'),
    ('waitlist_signups', 'authenticated', 'UPDATE')
  ) AS v(tbl, role, cmd) LOOP
    IF to_regclass('public.' || quote_ident(w.tbl)) IS NULL THEN
      RAISE EXCEPTION 'migration 10 drift: table % is missing', w.tbl;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = w.tbl
                AND p.permissive = 'PERMISSIVE' AND p.cmd IN (w.cmd, 'ALL')
                AND (p.roles @> ARRAY[w.role]::name[] OR p.roles @> ARRAY['public']::name[])) THEN
      RAISE EXCEPTION 'migration 10 drift: a policy now backs % % on %', w.role, w.cmd, w.tbl;
    END IF;
  END LOOP;
END $$;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.appeal_submissions FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.appeal_submissions FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.backer_claim_codes FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.backer_claim_codes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.call_participants FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.call_participants FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.call_sessions FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.call_sessions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.connector_activity FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.connector_activity FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.content_reports FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.content_reports FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.dm_members FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.dm_members FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.dm_messages FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.dm_messages FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.dm_threads FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.dm_threads FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.email_verification_codes FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.email_verification_codes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.feedback_submissions FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.feedback_submissions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.friend_activity_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.friend_activity_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.friend_content_seen FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.friend_content_seen FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.friends FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.friends FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.inbox_events FROM anon;
REVOKE INSERT, TRUNCATE, REFERENCES, TRIGGER ON public.inbox_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.main_message_participants FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.main_message_participants FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.main_message_threads FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.main_message_threads FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.main_messages FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.main_messages FROM authenticated;
REVOKE INSERT, REFERENCES, TRIGGER ON public.moderation_events FROM anon;
REVOKE INSERT, REFERENCES, TRIGGER ON public.moderation_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.moderation_policy_versions FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.moderation_policy_versions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.moderation_subject_state FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.moderation_subject_state FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.notifications FROM anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.notifications FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.oauth_identities FROM anon;
REVOKE INSERT, UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.oauth_identities FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.pending_signups FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.pending_signups FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.platform_emergency_state FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.platform_emergency_state FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.privileged_execution_intents FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.privileged_execution_intents FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.privileged_sessions FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.privileged_sessions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora FROM anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_comments FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.rora_comments FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_main_settings FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_main_settings FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_likes FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_likes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_shares FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_shares FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_views FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_post_views FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_posts FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.rora_posts FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_support_service_policies FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.rora_support_service_policies FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.saved_content FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.saved_content FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_interest_profiles FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_interest_profiles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_media_clusters FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_media_clusters FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_signal_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_signal_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_feature_jobs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_feature_jobs FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_features FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_features FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_signal_stats FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.self_verse_target_signal_stats FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_blocks FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.user_blocks FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_case_notes FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.user_case_notes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_connectors FROM anon;
REVOKE INSERT, UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.user_connectors FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_presence FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_presence FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_profiles FROM anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_profiles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_verse_activity_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.user_verse_activity_events FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.username_reservation_requests FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.username_reservation_requests FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.username_reservations FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.username_reservations FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_activity_events FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_activity_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_board_items FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_board_items FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_boards FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_boards FROM authenticated;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_channel_access_requests FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_channel_access_requests FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_channel_pins FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_channel_pins FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_channel_reads FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_channel_reads FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_channels FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_channels FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_memberships FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_memberships FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_messages FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_messages FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_presence FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_presence FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_room_members FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_room_members FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_rooms FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_chat_rooms FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_dismissed_suggestions FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_dismissed_suggestions FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_feed_events FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_feed_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_feed_user_profiles FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_feed_user_profiles FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_hub_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_hub_events FROM authenticated;
REVOKE INSERT, UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_invites FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_invites FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_likes FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_likes FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_memberships FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_memberships FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_owner_audit_events FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_owner_audit_events FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_recipe_instances FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_recipe_instances FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_search_history FROM anon;
REVOKE UPDATE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_search_history FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_asset_events FROM anon;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_asset_events FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_asset_features FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_asset_features FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_assets FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_assets FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_fetch_state FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_seed_fetch_state FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_settings FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_settings FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_setup_tasks FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_setup_tasks FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_sub_accounts FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_sub_accounts FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_settings FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_settings FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_tag_weights FROM anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_tag_weights FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_verse_stats FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verse_user_verse_stats FROM authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verses FROM anon;
REVOKE DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.verses FROM authenticated;
REVOKE UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.waitlist_signups FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.waitlist_signups FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.has_active_subaccount_for_versetype(bigint, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_active_chat_room_member(bigint, bigint) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_active_verse_member(bigint, bigint) FROM anon;
REVOKE EXECUTE ON FUNCTION public.owns_verse_of_chat_room(bigint, bigint) FROM anon;
REVOKE EXECUTE ON FUNCTION public.shares_active_user_created_verse(bigint, bigint, text) FROM anon;
COMMIT;
