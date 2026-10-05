-- Track B, Phase 8B follow-up: a conversation's messages are timestamped in
-- the order they become visible.
--
-- The defect (reproduced on the production schema, tests/messagesSinceCursor.pgproof.mjs):
-- a reader asks for "messages newer than the newest one I have" by created_at.
-- created_at was fixed BEFORE the row became visible -- by the API's clock when
-- it built the insert (main_messages), or at the start of the inserting
-- transaction (dm_messages, default now()) -- so a message stamped earlier
-- but committed later than another landed BEHIND a cursor that had already
-- passed it, and was never delivered by a "since" load (the 60 s poll when the
-- realtime stream is down, the subscription catch-up, the echo fold). The same
-- order decides unread: mark_main_thread_read and mark_dm_thread_read set the
-- read mark to the newest created_at they can see, so the late message also
-- counted as already read and never reached the badge. A message id is no
-- better: allocate_main_message_id_v1 hands ids out before the insert, and
-- sequences are not commit order either.
--
-- What changes: one BEFORE INSERT trigger per message table assigns the
-- row's created_at under a per-conversation lock that is held until the
-- inserting transaction ends:
--     created_at := greatest(the stamp it came with, newest in the conversation + 1 microsecond)
-- Every earlier writer of the conversation has committed or rolled back when
-- the lock is granted, and PostgreSQL releases locks only after a commit is
-- visible, so a message's created_at is later than every message that became
-- visible before it. For any snapshot, the visible messages of a conversation
-- are a prefix in (created_at, id) order: a cursor taken from what a reader saw
-- can never be overtaken. Ties cannot occur for new rows (strictly
-- increasing). Nothing changes for a writer whose stamp is already the newest,
-- which is the normal case; the stamp only moves forward, by microseconds,
-- when writers race.
--   * main_messages: the lock is the conversation row's FOR UPDATE that
--     guard_media_thread_removal_v1 already takes for every insert; the
--     trigger takes it again (a no-op) so it does not depend on that guard,
--     and it fires after the guards, so the lock order is exactly today's.
--   * dm_messages had no conversation lock: the trigger takes a
--     transaction-scoped advisory lock keyed by the conversation, first among
--     the table's BEFORE INSERT triggers (before any row lock), and not the
--     dm_threads row: mutate_owned_dm_message_v1 locks a message and then
--     updates dm_threads, and a reply's foreign-key check locks the message it
--     replies to, so a dm_threads row lock here could deadlock with a delete.
-- Only INSERT is affected. Edits and deletes keep created_at, so an edited
-- message keeps its place. No existing row is rewritten. Writers must run READ
-- COMMITTED (every API path does: PostgREST requests and RPCs).
--
-- Remaining edge, documented: if the newest message of a conversation is
-- deleted, a later insert is ordered after the remaining newest, not after the
-- deleted one; it can only land behind a reader's cursor taken at the deleted
-- message if its own stamp is older than that message, i.e. a clock stepped
-- back between the two writes.
--
-- Data: no new column, table or grant, no new data. Rollback:
-- TRACK_B_2026-10-03_message_commit_order.rollback.sql (drops the triggers and
-- the function; timestamps already assigned stay as they are).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_message_commit_order.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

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

-- main_messages: after the guards (guard_*, media_reference_fence and
-- risk_block_contact sort before "thread_"), holding the lock they hold.
DROP TRIGGER IF EXISTS thread_commit_order ON public.main_messages;
CREATE TRIGGER thread_commit_order BEFORE INSERT ON public.main_messages
  FOR EACH ROW EXECUTE FUNCTION public.message_commit_order_v1();

-- dm_messages: first ("a_" sorts before every other trigger on the table), so
-- the conversation lock is taken before any other trigger locks a row.
DROP TRIGGER IF EXISTS a_thread_commit_order ON public.dm_messages;
CREATE TRIGGER a_thread_commit_order BEFORE INSERT ON public.dm_messages
  FOR EACH ROW EXECUTE FUNCTION public.message_commit_order_v1();

COMMIT;
