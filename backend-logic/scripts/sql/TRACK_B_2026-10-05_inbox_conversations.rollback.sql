-- Revert matching v2 API/count caller first. No persisted rows are rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
DROP FUNCTION IF EXISTS public.mutate_inbox_presentation_v2(bigint,text,bigint,text[],jsonb,bigint[]);
DROP FUNCTION IF EXISTS public.inbox_conversation_snapshot_v2(bigint,bigint,bigint[]);
DROP FUNCTION IF EXISTS public.main_unread_message_count_v1(bigint);
DROP FUNCTION IF EXISTS public.main_thread_unread_counts_v1(bigint);
NOTIFY pgrst,'reload schema';
COMMIT;
