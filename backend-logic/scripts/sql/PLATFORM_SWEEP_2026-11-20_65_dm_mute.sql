-- Release 2.2.19n (owner brief S4, N19), migration 65: mute a DM (forward). Pre-approved by the owner ("I pre approve
-- everything", brief 2.2.19n).
--
-- Owner, 20 Nov 2026: "IF a user is muted, any incoming message wont be alerted to the user, bascally mute the
-- notifcations". A mute is one person's setting on their own seat of one conversation, beside closed_at:
--   muted_until NULL        not muted
--   muted_until 'infinity'  until they unmute
--   muted_until <time>      until then (a passed time reads as not muted; nothing has to clear it)
-- Not a user_blocks kind: that table holds one relation per pair, and any relation there means "never alert".
--
-- main_unread_alert_count_v1(user) is the unread MESSAGE total that alerts: the same per-thread counts as
-- main_unread_message_count_v1 (main_thread_unread_counts_v1: open seats, admitted messages from others after
-- last_read_at), leaving out threads the user has muted now. The thread list keeps its own per-thread unreadCount.
--
-- One nullable column (no default: no table rewrite) and one function. No row is changed.
-- Execute: service_role only. Verify: …_65_dm_mute.verify.sql. Rollback: …_65_dm_mute.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m65$ BEGIN
  IF to_regclass('public.main_message_participants') IS NULL THEN RAISE EXCEPTION 'm65_precondition: main_message_participants is missing'; END IF;
  IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='main_message_participants' AND column_name='muted_until') THEN
    RAISE EXCEPTION 'm65_precondition: muted_until exists';
  END IF;
  IF to_regprocedure('public.main_thread_unread_counts_v1(bigint)') IS NULL THEN RAISE EXCEPTION 'm65_precondition: main_thread_unread_counts_v1 is missing'; END IF;
  IF to_regprocedure('public.main_unread_alert_count_v1(bigint)') IS NOT NULL THEN RAISE EXCEPTION 'm65_precondition: main_unread_alert_count_v1 exists'; END IF;
END $m65$;

ALTER TABLE public.main_message_participants ADD COLUMN muted_until timestamptz NULL;
COMMENT ON COLUMN public.main_message_participants.muted_until IS
 'Release 2.2.19n S4: this person muted this conversation until then (infinity = until they unmute; NULL or a passed time = not muted). Mutes pushes and leaves the thread out of alert totals; the thread list, realtime and calls are unchanged.';

CREATE FUNCTION public.main_unread_alert_count_v1(p_user_id bigint)
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
  SELECT coalesce(sum(u.unread_count), 0)::bigint
  FROM public.main_thread_unread_counts_v1(p_user_id) u
  JOIN public.main_message_participants p ON p.thread_id = u.thread_id AND p.user_id = p_user_id
  WHERE p.muted_until IS NULL OR p.muted_until <= now()
$function$;
COMMENT ON FUNCTION public.main_unread_alert_count_v1(bigint) IS
 'Release 2.2.19n migration 65: unread Main DM messages that alert (main_unread_message_count_v1 without the threads muted now)';
REVOKE ALL ON FUNCTION public.main_unread_alert_count_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.main_unread_alert_count_v1(bigint) TO service_role;
COMMIT;
