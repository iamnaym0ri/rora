-- Release 2.2.19i, migration 59 rollback: re-arm routing revision 3 (framing on anthropic/balanced, Sonnet 5.5) and
-- stand revision 4 down. Revision 4 stays as superseded history. Independent of the API: the 2.2.19h and 2.2.19i APIs
-- both run on either revision.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m59r$
DECLARE r3 uuid; r4 uuid; root uuid;
BEGIN
  SELECT id INTO r4 FROM public.intelligence_routing_revisions WHERE revision_seq = 4 AND status = 'active';
  IF r4 IS NULL THEN RAISE EXCEPTION 'm59_rollback: routing seq 4 is not the active revision'; END IF;
  SELECT id INTO r3 FROM public.intelligence_routing_revisions WHERE revision_seq = 3 AND status = 'superseded';
  IF r3 IS NULL THEN RAISE EXCEPTION 'm59_rollback: routing seq 3 is not available to re-arm'; END IF;
  SELECT id INTO root FROM public.privileged_accounts
   WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
  UPDATE public.intelligence_routing_revisions SET status = 'superseded', superseded_at = clock_timestamp() WHERE id = r4;
  UPDATE public.intelligence_routing_revisions
     SET status = 'active', superseded_at = NULL,
         activated_by_privileged_account_id = COALESCE(activated_by_privileged_account_id, root)
   WHERE id = r3;
  RAISE NOTICE 'migration_59_rolled_back routing_seq=3 active';
END $m59r$;
COMMIT;
