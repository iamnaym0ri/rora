-- Rollback for TRACK_B_2026-10-03_message_commit_order.sql (Phase 8B follow-up).
--
-- Drops the two triggers and their function, restoring production's insert
-- path as it was: created_at is again whatever the insert carries (the API's
-- stamp for main_messages, now() for dm_messages). Timestamps the triggers
-- already assigned are not rewritten. The application's (created_at, id)
-- cursor (messagingModel.js, lookIntoService.js) works with or without the
-- triggers; without them, a message stamped earlier but committed later can
-- again land behind a reader's cursor.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_message_commit_order.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP TRIGGER IF EXISTS thread_commit_order ON public.main_messages;
DROP TRIGGER IF EXISTS a_thread_commit_order ON public.dm_messages;
DROP FUNCTION IF EXISTS public.message_commit_order_v1();

COMMIT;
