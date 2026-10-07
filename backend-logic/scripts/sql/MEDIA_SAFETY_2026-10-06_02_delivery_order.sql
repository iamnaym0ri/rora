-- Media safety 02: delivery order separate from creation time (contract §3.2).
--
-- A message held for screening is created at T0 and becomes visible to its
-- recipients at T5, when it is released. Its created_at stays T0 -- creation
-- time is immutable; history ("before") paging keeps (created_at, id). What
-- recipients page "since", count as unread and mark as read is the new
-- visible_at:
--   * main_messages, dm_messages, verse_chat_messages gain visible_at timestamptz.
--   * The BEFORE INSERT commit-order trigger (TRACK_B_2026-10-03_message_commit_order.sql)
--     now also stamps visible_at := created_at for an unheld row, and leaves it
--     NULL for a row the admission trigger (migration 03) marked held.
--   * The conversation's "newest" now includes visible_at, so an unheld row
--     inserted after a release is stamped after the released row: under the
--     conversation lock, created_at := greatest(its stamp, newest created_at
--     or visible_at + 1 microsecond). This is the trigger's existing insert-time
--     stamping (a new row, never a committed one); it keeps the invariant the
--     contract states: an unheld row has visible_at = created_at, so a
--     client-built created_at|id cursor still works.
--   * Release (migration 06) sets visible_at := greatest(clock_timestamp(),
--     newest in the conversation + 1 microsecond) under the same lock. No
--     created_at is ever rewritten after commit.
--   * verse_chat_messages had no commit-order trigger. It gets one, keyed by
--     the conversation (verse_type, channel_key) with a transaction-scoped
--     advisory lock -- the dm_messages shape -- so a release and a concurrent
--     insert in one channel are ordered.
--   * Rows that existed before this migration keep visible_at NULL (no row is
--     rewritten). Every reader treats NULL on a row WITHOUT an admission as
--     "visible since created_at" (coalesce(visible_at, created_at)); a NULL on
--     a row WITH an admission is a held row. See 04 for the SQL readers and the
--     report for the PostgREST since-filter the API uses.
--
-- Indexes: (conversation, visible_at, id) per table. Built inside the
-- transaction (brief write lock on each table while it builds; the message
-- tables are small enough that this is seconds, statement_timeout bounds it).
--
-- Rollback: MEDIA_SAFETY_2026-10-06_02_delivery_order.rollback.sql (restores the
-- 2026-10-03 trigger function, drops the verse chat trigger, the indexes and
-- the columns).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_02_delivery_order.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

ALTER TABLE public.main_messages ADD COLUMN IF NOT EXISTS visible_at timestamptz;
ALTER TABLE public.dm_messages ADD COLUMN IF NOT EXISTS visible_at timestamptz;
ALTER TABLE public.verse_chat_messages ADD COLUMN IF NOT EXISTS visible_at timestamptz;

COMMENT ON COLUMN public.main_messages.visible_at IS
  'When recipients could first see this message (delivery order). NULL with an admission = held; NULL without one = pre-2026-10-06 row, visible since created_at.';
COMMENT ON COLUMN public.dm_messages.visible_at IS
  'When recipients could first see this message (delivery order). NULL with an admission = held; NULL without one = pre-2026-10-06 row, visible since created_at.';
COMMENT ON COLUMN public.verse_chat_messages.visible_at IS
  'When recipients could first see this message (delivery order). NULL with an admission = held; NULL without one = pre-2026-10-06 row, visible since created_at.';

CREATE OR REPLACE FUNCTION public.message_commit_order_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE newest timestamptz; newest_visible timestamptz; held boolean;
BEGIN
  IF TG_TABLE_NAME = 'main_messages' THEN
    -- The conversation's row lock, as guard_media_thread_removal_v1 takes it.
    PERFORM 1 FROM public.main_message_threads WHERE id = NEW.thread_id FOR UPDATE;
    SELECT max(m.created_at) INTO newest FROM public.main_messages m WHERE m.thread_id = NEW.thread_id;
    SELECT max(m.visible_at) INTO newest_visible FROM public.main_messages m WHERE m.thread_id = NEW.thread_id;
    held := coalesce(NEW.meta -> 'mediaAdmission' ->> 'admissionId', '') <> '';
  ELSIF TG_TABLE_NAME = 'dm_messages' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('rora.dm_messages.commit_order:' || NEW.thread_id::text, 0));
    SELECT max(m.created_at) INTO newest FROM public.dm_messages m WHERE m.thread_id = NEW.thread_id;
    SELECT max(m.visible_at) INTO newest_visible FROM public.dm_messages m WHERE m.thread_id = NEW.thread_id;
    held := coalesce(to_jsonb(NEW) -> 'media_admission' ->> 'admissionId', '') <> '';
  ELSIF TG_TABLE_NAME = 'verse_chat_messages' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('rora.verse_chat_messages.commit_order:' || NEW.verse_type || ':' || NEW.channel_key, 0));
    SELECT max(m.created_at) INTO newest FROM public.verse_chat_messages m WHERE m.verse_type = NEW.verse_type AND m.channel_key = NEW.channel_key;
    SELECT max(m.visible_at) INTO newest_visible FROM public.verse_chat_messages m WHERE m.verse_type = NEW.verse_type AND m.channel_key = NEW.channel_key;
    held := coalesce(to_jsonb(NEW) -> 'media_admission' ->> 'admissionId', '') <> '';
  ELSE
    RAISE EXCEPTION 'message_commit_order_v1 orders main_messages, dm_messages and verse_chat_messages only, not %', TG_TABLE_NAME;
  END IF;
  -- The lock is held: every earlier writer of this conversation (and every
  -- release in it) has finished, and this statement's snapshot sees its row.
  newest := greatest(newest, newest_visible);  -- greatest() ignores NULL
  IF newest IS NOT NULL AND (NEW.created_at IS NULL OR NEW.created_at <= newest) THEN
    NEW.created_at := newest + interval '1 microsecond';
  END IF;
  -- Held rows have no delivery time until media_safety_release_v1 gives them one.
  NEW.visible_at := CASE WHEN held THEN NULL ELSE NEW.created_at END;
  RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION public.message_commit_order_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.message_commit_order_v1() FROM anon, authenticated;

-- main_messages and dm_messages keep their triggers (unchanged definitions).
DROP TRIGGER IF EXISTS thread_commit_order ON public.main_messages;
CREATE TRIGGER thread_commit_order BEFORE INSERT ON public.main_messages
  FOR EACH ROW EXECUTE FUNCTION public.message_commit_order_v1();
DROP TRIGGER IF EXISTS a_thread_commit_order ON public.dm_messages;
CREATE TRIGGER a_thread_commit_order BEFORE INSERT ON public.dm_messages
  FOR EACH ROW EXECUTE FUNCTION public.message_commit_order_v1();
-- verse_chat_messages: first among its BEFORE INSERT triggers except the
-- admission trigger of 03 ("a_media_admission" sorts before it and only reads).
DROP TRIGGER IF EXISTS a_thread_commit_order ON public.verse_chat_messages;
CREATE TRIGGER a_thread_commit_order BEFORE INSERT ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.message_commit_order_v1();

CREATE INDEX IF NOT EXISTS main_messages_thread_visible_idx ON public.main_messages (thread_id, visible_at, id);
CREATE INDEX IF NOT EXISTS dm_messages_thread_visible_idx ON public.dm_messages (thread_id, visible_at, id);
CREATE INDEX IF NOT EXISTS verse_chat_messages_channel_visible_idx ON public.verse_chat_messages (verse_type, channel_key, visible_at, id);

COMMIT;
