-- PROPOSAL ONLY. Never run automatically. Revert dependent API first.
-- Explicit operator-authorized rollback of additive Batch 3 share objects.
-- No messages, operation receipts/tombstones, friendships or other data removed.
BEGIN;
SET LOCAL lock_timeout TO '5s';
SET LOCAL statement_timeout TO '30s';
DROP TRIGGER IF EXISTS guard_feed_share_friend ON public.main_messages;
DROP FUNCTION IF EXISTS public.guard_feed_share_friend_v1();
DROP FUNCTION IF EXISTS public.feed_share_recipients_v1(bigint,text,integer,timestamptz,bigint,text,bigint);
NOTIFY pgrst,'reload schema';
COMMIT;
