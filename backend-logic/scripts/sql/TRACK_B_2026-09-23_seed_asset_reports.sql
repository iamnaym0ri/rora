-- REPORTING RORA'S OWN CURATED CONTENT (Track B / Phase 7.5, §6)
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Applied to the isolated proof database
-- and verified there. The operator applies it with the rest of the Phase 7.5
-- set.
--
-- THE GAP. `seed_asset` is one of the eight subject types in
-- `moderationArch/shared/contracts.js`, and moderators can already act on one:
-- `seedAssetModerationService` clears, soft-hides, quarantines, removes and
-- restores them, and `moderation_subject_state`'s own CHECK already accepts the
-- type. A USER cannot report one. It is missing from `reportSchema`, and — the
-- part a reading of the Zod schema alone would miss — it is missing from the
-- database CHECK too, verified against the live catalog on 2026-09-23:
--
--   content_reports_subject_type_check CHECK (subject_type = ANY (ARRAY[
--     'post','comment','main_dm_message','verse_dm_message',
--     'verse_chat_message','user_profile','verse_profile']))
--
-- So the one kind of content Rora itself put in front of people is the one kind
-- nobody can report. Both stores require a report mechanism that covers the
-- content users actually see, and a curated feed is content users actually see.
--
-- WHY THIS IS A WIDENING AND NOT A REWRITE. The constraint is replaced by one
-- that accepts everything it accepted before, plus `seed_asset`. No existing
-- row can violate it, so it validates immediately without a table rewrite. The
-- eight types now match `ALL_SUBJECT_TYPES` in the application contract exactly,
-- which is the point: two lists that are supposed to be the same list had
-- drifted, and nothing compared them.

BEGIN;

ALTER TABLE public.content_reports
  DROP CONSTRAINT IF EXISTS content_reports_subject_type_check;

ALTER TABLE public.content_reports
  ADD CONSTRAINT content_reports_subject_type_check
  CHECK (subject_type = ANY (ARRAY[
    'post', 'comment', 'seed_asset', 'main_dm_message', 'verse_dm_message',
    'verse_chat_message', 'user_profile', 'verse_profile'
  ]));

COMMENT ON CONSTRAINT content_reports_subject_type_check ON public.content_reports IS
  'The eight subject types of ALL_SUBJECT_TYPES. seed_asset added 2026-09-23 (Phase 7.5): moderators could always act on a seed asset and users could never report one.';

COMMIT;
