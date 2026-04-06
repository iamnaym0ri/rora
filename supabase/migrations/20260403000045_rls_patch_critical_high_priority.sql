-- Migration 045: Enable RLS on critical and high-priority tables
--
-- CRITICAL: Admin tables — RLS enabled with NO policies.
--   Only service_role (which bypasses RLS) can access these.
--   This blocks any authenticated/anon user from reading admin data.
--
-- HIGH: User-facing tables — RLS with user-scoped policies.
--   Users can only see their own rows.

-- ════════════════════════════════════════════════════════════════════
-- CRITICAL TIER — Admin / Auth (lock down entirely)
-- ════════════════════════════════════════════════════════════════════

-- privileged_accounts: admin credentials (password_hash, totp_secret)
ALTER TABLE public.privileged_accounts ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

-- privileged_sessions: active admin session tokens
ALTER TABLE public.privileged_sessions ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

-- privilege_audit_log: admin action history
ALTER TABLE public.privilege_audit_log ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

-- ════════════════════════════════════════════════════════════════════
-- CRITICAL TIER — User PII
-- ════════════════════════════════════════════════════════════════════

-- notifications: user-targeted messages
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_notifications" ON public.notifications;
CREATE POLICY "user_select_own_notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_update_own_notifications" ON public.notifications;
CREATE POLICY "user_update_own_notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- user_blocks: who-blocked-whom
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_blocks" ON public.user_blocks;
CREATE POLICY "user_select_own_blocks"
  ON public.user_blocks FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_insert_own_blocks" ON public.user_blocks;
CREATE POLICY "user_insert_own_blocks"
  ON public.user_blocks FOR INSERT TO authenticated
  WITH CHECK (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_delete_own_blocks" ON public.user_blocks;
CREATE POLICY "user_delete_own_blocks"
  ON public.user_blocks FOR DELETE TO authenticated
  USING (user_id = get_app_user_id());

-- ════════════════════════════════════════════════════════════════════
-- HIGH TIER — User behavioral / profiling data
-- ════════════════════════════════════════════════════════════════════

-- verse_user_tag_weights: taste profile vectors
ALTER TABLE public.verse_user_tag_weights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_tag_weights" ON public.verse_user_tag_weights;
CREATE POLICY "user_select_own_tag_weights"
  ON public.verse_user_tag_weights FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_manage_own_tag_weights" ON public.verse_user_tag_weights;
CREATE POLICY "user_manage_own_tag_weights"
  ON public.verse_user_tag_weights FOR ALL TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- verse_user_verse_stats: per-user engagement stats
ALTER TABLE public.verse_user_verse_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_verse_stats" ON public.verse_user_verse_stats;
CREATE POLICY "user_select_own_verse_stats"
  ON public.verse_user_verse_stats FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

-- verse_hub_events: user activity log
ALTER TABLE public.verse_hub_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_hub_events" ON public.verse_hub_events;
CREATE POLICY "user_select_own_hub_events"
  ON public.verse_hub_events FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

-- verse_chat_presence: real-time presence data
-- Uses subaccount_id, not user_id directly. Allow read for authenticated
-- (presence is inherently shared) but restrict writes to own subaccount.
ALTER TABLE public.verse_chat_presence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select_chat_presence" ON public.verse_chat_presence;
CREATE POLICY "authenticated_select_chat_presence"
  ON public.verse_chat_presence FOR SELECT TO authenticated
  USING (true);

-- friend_content_seen: browsing patterns
ALTER TABLE public.friend_content_seen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_content_seen" ON public.friend_content_seen;
CREATE POLICY "user_select_own_content_seen"
  ON public.friend_content_seen FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_manage_own_content_seen" ON public.friend_content_seen;
CREATE POLICY "user_manage_own_content_seen"
  ON public.friend_content_seen FOR ALL TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- verse_likes: verse preference graph
ALTER TABLE public.verse_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_verse_likes" ON public.verse_likes;
CREATE POLICY "user_select_own_verse_likes"
  ON public.verse_likes FOR SELECT TO authenticated
  USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_manage_own_verse_likes" ON public.verse_likes;
CREATE POLICY "user_manage_own_verse_likes"
  ON public.verse_likes FOR ALL TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- ════════════════════════════════════════════════════════════════════
-- HIGH TIER — Reporting / Appeals (user-submitted, sensitive)
-- ════════════════════════════════════════════════════════════════════

-- content_reports: reporter identity
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_reports" ON public.content_reports;
CREATE POLICY "user_select_own_reports"
  ON public.content_reports FOR SELECT TO authenticated
  USING (reporter_user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_insert_own_reports" ON public.content_reports;
CREATE POLICY "user_insert_own_reports"
  ON public.content_reports FOR INSERT TO authenticated
  WITH CHECK (reporter_user_id = get_app_user_id());

-- feedback_submissions: reporter identity
ALTER TABLE public.feedback_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_feedback" ON public.feedback_submissions;
CREATE POLICY "user_select_own_feedback"
  ON public.feedback_submissions FOR SELECT TO authenticated
  USING (reporter_user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_insert_own_feedback" ON public.feedback_submissions;
CREATE POLICY "user_insert_own_feedback"
  ON public.feedback_submissions FOR INSERT TO authenticated
  WITH CHECK (reporter_user_id = get_app_user_id());

-- appeal_submissions: appellant identity
ALTER TABLE public.appeal_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_select_own_appeals" ON public.appeal_submissions;
CREATE POLICY "user_select_own_appeals"
  ON public.appeal_submissions FOR SELECT TO authenticated
  USING (appellant_user_id = get_app_user_id());

DROP POLICY IF EXISTS "user_insert_own_appeals" ON public.appeal_submissions;
CREATE POLICY "user_insert_own_appeals"
  ON public.appeal_submissions FOR INSERT TO authenticated
  WITH CHECK (appellant_user_id = get_app_user_id());

-- ════════════════════════════════════════════════════════════════════
-- MEDIUM TIER — Moderation (lock down to service_role only)
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE public.moderation_subject_state ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

ALTER TABLE public.moderation_events ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

ALTER TABLE public.moderation_policy_versions ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access

ALTER TABLE public.platform_emergency_state ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access
