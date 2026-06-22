-- =====================================================================
-- 2026-06-21 — Fix verse_moderation_reports target_type / target_present
--              CHECK constraints to match the application schema.
-- =====================================================================
--
-- Bug (pre-existing, surfaced by the R6 live multi-member E2E)
-- -----------------------------------------------------------
-- The API + service accept reports whose `target_type` is one of:
--   message | channel | user | verse | post | resource
-- For `post` and `resource` targets the object id rides in the overloaded
-- `message_id` text column (the table has no post_id / resource_id column;
-- `target_type` disambiguates). See
-- `backend-logic/verseArch/schemas/verseModerationReportCreateSchema.js` and
-- `verseModerationService.createReport`.
--
-- But the production table still carried the ORIGINAL constraints:
--   verse_moderation_reports_target_type_check
--     → target_type IN ('message','channel','user','verse')         -- no post/resource
--   verse_moderation_reports_target_present_check
--     → branches for verse/message/channel/user only                -- no post/resource
--
-- Result: EVERY `post` and `resource` report failed at INSERT with a CHECK
-- violation (HTTP 500 "failed to create report"). In-memory contract tests do
-- not enforce DB CHECKs, so this was invisible until a real-DB E2E ran.
--
-- This migration widens both constraints to match the app. It is additive and
-- NON-DESTRUCTIVE: the allowed set only grows, so every existing row already
-- satisfies the new constraints. No data is changed.
--
-- Apply: Supabase SQL editor or `psql "$DATABASE_URL"`. Idempotent.
--
-- Rollback (re-narrow — only safe if no post/resource reports exist yet):
--   see the original definitions quoted above.
-- =====================================================================

ALTER TABLE verse_moderation_reports
  DROP CONSTRAINT IF EXISTS verse_moderation_reports_target_type_check;
ALTER TABLE verse_moderation_reports
  ADD CONSTRAINT verse_moderation_reports_target_type_check
  CHECK (target_type IN ('message','channel','user','verse','post','resource'));

ALTER TABLE verse_moderation_reports
  DROP CONSTRAINT IF EXISTS verse_moderation_reports_target_present_check;
ALTER TABLE verse_moderation_reports
  ADD CONSTRAINT verse_moderation_reports_target_present_check
  CHECK (
    target_type = 'verse'
    OR (target_type = 'message'  AND message_id IS NOT NULL)
    OR (target_type = 'channel'  AND channel_id IS NOT NULL)
    OR (target_type = 'user'     AND reported_user_id IS NOT NULL)
    -- post + resource object ids both ride in message_id (target_type disambiguates)
    OR (target_type = 'post'     AND message_id IS NOT NULL)
    OR (target_type = 'resource' AND message_id IS NOT NULL)
  );

NOTIFY pgrst, 'reload schema';
