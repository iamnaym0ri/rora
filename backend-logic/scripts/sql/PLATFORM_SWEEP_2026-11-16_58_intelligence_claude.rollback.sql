-- Release 2.2.19g, migration 58 rollback: pricing revision 1 is active again; routing revision 3 is removed if it was
-- never armed, and kept as superseded history if it was (roll 58b back first if it is active). Revision 2's pricing rows stay as history (valuations name it).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m58r$
DECLARE p1 uuid; p2 uuid; r3 uuid; root uuid;
BEGIN
  SELECT id INTO r3 FROM public.intelligence_routing_revisions WHERE revision_seq = 3;
  IF r3 IS NOT NULL AND EXISTS (SELECT 1 FROM public.intelligence_routing_revisions WHERE id = r3 AND status = 'active') THEN
    RAISE EXCEPTION 'm58_rollback: routing seq 3 is active; roll back migration 58b first';
  END IF;
  -- A revision that was never armed is removed (its rules cascade); one that was armed stays as superseded history.
  DELETE FROM public.intelligence_routing_revisions WHERE id = r3 AND activated_at IS NULL;
  SELECT id INTO p1 FROM public.intelligence_pricing_revisions WHERE revision_seq = 1;
  SELECT id INTO p2 FROM public.intelligence_pricing_revisions WHERE revision_seq = 2 AND status = 'active';
  IF p2 IS NOT NULL THEN
    UPDATE public.intelligence_pricing_revisions SET status = 'superseded' WHERE id = p2;
    -- Revision 1 was armed before the active-shape check existed; an active row now names its activator.
    SELECT id INTO root FROM public.privileged_accounts
     WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
    UPDATE public.intelligence_pricing_revisions
       SET status = 'active', activated_by_privileged_account_id = COALESCE(activated_by_privileged_account_id, root)
     WHERE id = p1;
  END IF;
  RAISE NOTICE 'migration_58_rolled_back';
END $m58r$;
COMMIT;
