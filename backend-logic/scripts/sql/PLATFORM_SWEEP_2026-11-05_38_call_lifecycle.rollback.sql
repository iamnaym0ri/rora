-- Data-preserving rollback: first restore the preceding API and stop its new
-- lifecycle drainer. Retain every column/index/row/event and all terminal times.
-- Disable new RPC entry points; no DROP, DELETE, lossy conversion or backfill.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.call_sessions IN ACCESS EXCLUSIVE MODE;
REVOKE ALL ON FUNCTION public.transition_call_v2(bigint,text,bigint,bigint),public.create_call_v2(bigint,bigint,text,text,text,uuid),public.expire_unanswered_calls_v2() FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
