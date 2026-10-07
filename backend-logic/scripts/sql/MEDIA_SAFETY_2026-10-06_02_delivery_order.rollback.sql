-- Rollback for MEDIA_SAFETY_2026-10-06_02_delivery_order.sql.
--
-- Restores message_commit_order_v1 exactly as TRACK_B_2026-10-03_message_commit_order.sql
-- defined it (main_messages and dm_messages only), drops the verse chat
-- commit-order trigger, the three visible_at indexes and the visible_at
-- columns. Run after the rollbacks of 13..03. created_at values are untouched;
-- a held message stays held (its moderation_subject_state row is not touched),
-- but its delivery time is gone with the column.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_02_delivery_order.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DROP TRIGGER IF EXISTS a_thread_commit_order ON public.verse_chat_messages;

CREATE OR REPLACE FUNCTION public.message_commit_order_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE newest timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'main_messages' THEN
    -- The conversation's row lock, as guard_media_thread_removal_v1 takes it.
    PERFORM 1 FROM public.main_message_threads WHERE id = NEW.thread_id FOR UPDATE;
    SELECT max(m.created_at) INTO newest FROM public.main_messages m WHERE m.thread_id = NEW.thread_id;
  ELSIF TG_TABLE_NAME = 'dm_messages' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('rora.dm_messages.commit_order:' || NEW.thread_id::text, 0));
    SELECT max(m.created_at) INTO newest FROM public.dm_messages m WHERE m.thread_id = NEW.thread_id;
  ELSE
    RAISE EXCEPTION 'message_commit_order_v1 orders main_messages and dm_messages only, not %', TG_TABLE_NAME;
  END IF;
  -- The lock is held: every earlier writer of this conversation has finished,
  -- and this statement's snapshot (taken after the wait) sees its row.
  IF newest IS NOT NULL AND (NEW.created_at IS NULL OR NEW.created_at <= newest) THEN
    NEW.created_at := newest + interval '1 microsecond';
  END IF;
  RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION public.message_commit_order_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.message_commit_order_v1() FROM anon, authenticated;

DROP INDEX IF EXISTS public.main_messages_thread_visible_idx;
DROP INDEX IF EXISTS public.dm_messages_thread_visible_idx;
DROP INDEX IF EXISTS public.verse_chat_messages_channel_visible_idx;

ALTER TABLE public.main_messages DROP COLUMN IF EXISTS visible_at;
ALTER TABLE public.dm_messages DROP COLUMN IF EXISTS visible_at;
ALTER TABLE public.verse_chat_messages DROP COLUMN IF EXISTS visible_at;

COMMIT;
