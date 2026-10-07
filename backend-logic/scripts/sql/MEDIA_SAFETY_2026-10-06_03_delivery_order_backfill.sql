-- Media safety 03 ★ STOP-AND-ASK (rewrites existing rows): give every
-- existing message its delivery time.
--
-- Why: migration 02 adds visible_at without touching existing rows, so every
-- message written before it has visible_at NULL. The SQL readers of 05 treat
-- "NULL and no admission" as visible since created_at, but the API's PostgREST
-- queries in this batch filter `visible_at IS NOT NULL` for since-paging and
-- the conversation preview (roraArch/models/messagingModel.js,
-- pushArch/pushConversation.js). Without this fill, a client that was offline
-- across the release would miss messages written before it, and an existing
-- conversation's preview would be empty until its next message.
--
-- What: visible_at := created_at for every message that has no admission.
-- created_at is not touched. Held rows (an admission exists) are not touched:
-- they keep NULL until media_safety_release_v1. Rows already held by ordinary
-- moderation (e.g. message 278) get a delivery time but stay hidden by their
-- moderation_subject_state row, exactly as today.
--
-- How: each table's USER triggers are disabled for the UPDATE inside this one
-- transaction and re-enabled before COMMIT, so the fill does not fire the
-- content guards (which would refuse the rows of an account pending deletion),
-- the media reference index, upload finalisation, or one media-cache
-- invalidation per row. ALTER TABLE ... DISABLE TRIGGER takes a SHARE ROW
-- EXCLUSIVE lock: writers to that table wait until COMMIT. No other session
-- ever observes the triggers disabled. Needs the table owner (`postgres`).
--
-- Order: after 02, before 04 (so no admission exists yet; the NOT EXISTS makes
-- a later run safe too). Idempotent: a second run updates nothing.
-- Rollback: MEDIA_SAFETY_2026-10-06_03_delivery_order_backfill.rollback.sql (no-op by design; see there).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_03_delivery_order_backfill.sql

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '600s';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='main_messages' AND column_name='visible_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='dm_messages' AND column_name='visible_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='verse_chat_messages' AND column_name='visible_at') THEN
    RAISE EXCEPTION 'apply MEDIA_SAFETY_2026-10-06_02_delivery_order.sql first';
  END IF;
END $$;

ALTER TABLE public.main_messages DISABLE TRIGGER USER;
UPDATE public.main_messages m SET visible_at = m.created_at
 WHERE m.visible_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'main_dm_message' AND a.subject_id = m.id::text);
ALTER TABLE public.main_messages ENABLE TRIGGER USER;

ALTER TABLE public.dm_messages DISABLE TRIGGER USER;
UPDATE public.dm_messages m SET visible_at = m.created_at
 WHERE m.visible_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'verse_dm_message' AND a.subject_id = m.id::text);
ALTER TABLE public.dm_messages ENABLE TRIGGER USER;

ALTER TABLE public.verse_chat_messages DISABLE TRIGGER USER;
UPDATE public.verse_chat_messages m SET visible_at = m.created_at
 WHERE m.visible_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'verse_chat_message' AND a.subject_id = m.id::text);
ALTER TABLE public.verse_chat_messages ENABLE TRIGGER USER;

COMMIT;
