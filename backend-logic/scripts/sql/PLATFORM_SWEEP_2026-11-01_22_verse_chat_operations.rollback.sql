-- Rollback of PLATFORM-SWEEP migration 22 (reliable native room sends: receipts, tombstones, three columns,
-- two triggers, the cancel function).
--
-- Data-preserving: it REFUSES while any receipt or tombstone exists, or while any room message carries an
-- operation column value (they are what keeps a retry from creating a second copy; keep them and roll back
-- the API only: the older API never sets the columns, so the triggers then pass every insert unchanged).
-- With none, it removes everything 22 added. Re-running refuses.
--
-- Concurrency (the PS-SEC-DB-721/063 rule): the tables the guard reads are locked ACCESS EXCLUSIVE FIRST and
-- held until COMMIT, so a reliable send still in flight finishes before the guard reads (it then refuses), or
-- the lock is not obtained within lock_timeout and nothing changes. READ COMMITTED gives the guard a fresh
-- snapshot after the locks.

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.verse_chat_messages, public.verse_chat_operation_receipts, public.verse_chat_operation_tombstones
  IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.verse_chat_operation_receipts) THEN
    RAISE EXCEPTION 'migration 22 rollback: operation receipts exist; keep them and roll back the API only';
  END IF;
  IF EXISTS (SELECT 1 FROM public.verse_chat_operation_tombstones) THEN
    RAISE EXCEPTION 'migration 22 rollback: operation tombstones exist; keep them and roll back the API only';
  END IF;
  IF EXISTS (SELECT 1 FROM public.verse_chat_messages
              WHERE client_operation_id IS NOT NULL OR client_request_hash IS NOT NULL OR replaces_message_id IS NOT NULL) THEN
    RAISE EXCEPTION 'migration 22 rollback: room messages carry operation values; keep them and roll back the API only';
  END IF;
END
$$;

DROP TRIGGER record_verse_chat_operation ON public.verse_chat_messages;
DROP TRIGGER a_verse_chat_operation_guard ON public.verse_chat_messages;
DROP FUNCTION public.cancel_verse_chat_operation_v1(bigint, uuid, text);
DROP FUNCTION public.record_verse_chat_operation_v1();
DROP FUNCTION public.verse_chat_operation_guard_v1();
ALTER TABLE public.verse_chat_messages
  DROP COLUMN replaces_message_id,
  DROP COLUMN client_request_hash,
  DROP COLUMN client_operation_id;
DROP TABLE public.verse_chat_operation_tombstones;
DROP TABLE public.verse_chat_operation_receipts;

COMMIT;
