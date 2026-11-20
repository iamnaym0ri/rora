-- Release 2.2.19n, migration 65 rollback: removes the alert total and the mute column (every mute is lost). Roll the
-- API and the push dispatcher back to 2.2.19m first: 2.2.19n reads and writes muted_until.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.main_unread_alert_count_v1(bigint);
ALTER TABLE public.main_message_participants DROP COLUMN IF EXISTS muted_until;
COMMIT;
