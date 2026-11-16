-- Release 2.2.19g, migration 58b rollback: re-arm routing revision 2 (translation -> OpenAI) and stand revision 3 down.
-- With the 2.2.19g API, the legal provider boundary refuses OpenAI for translation, so Verse setup fails closed until
-- the API is rolled back as well (rollback order: L15, website, this, API).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m58br$
DECLARE r2 uuid; r3 uuid; root uuid;
BEGIN
  SELECT id INTO r3 FROM public.intelligence_routing_revisions WHERE revision_seq = 3 AND status = 'active';
  IF r3 IS NULL THEN RAISE EXCEPTION 'm58b_rollback: routing seq 3 is not the active revision'; END IF;
  SELECT id INTO r2 FROM public.intelligence_routing_revisions WHERE revision_seq = 2 AND status = 'superseded';
  IF r2 IS NULL THEN RAISE EXCEPTION 'm58b_rollback: routing seq 2 is not available to re-arm'; END IF;
  -- Revision 2 was armed before the active-shape check existed; an active row now names its activator.
  SELECT id INTO root FROM public.privileged_accounts
   WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
  UPDATE public.intelligence_routing_revisions SET status = 'superseded', superseded_at = clock_timestamp() WHERE id = r3;
  UPDATE public.intelligence_routing_revisions
     SET status = 'active', superseded_at = NULL,
         activated_by_privileged_account_id = COALESCE(activated_by_privileged_account_id, root)
   WHERE id = r2;
  RAISE NOTICE 'migration_58b_rolled_back routing_seq=2 active';
END $m58br$;
COMMIT;
