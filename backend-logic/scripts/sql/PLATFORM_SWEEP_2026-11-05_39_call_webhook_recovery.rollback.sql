-- Restore prior API and stop the new drainer first. Preserve every receipt,
-- session, participant, event, retry timestamp and index; no data loss.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.call_webhook_events IN ACCESS EXCLUSIVE MODE;
REVOKE ALL ON FUNCTION public.process_call_webhook_v2(text),public.drain_call_webhooks_v2() FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
