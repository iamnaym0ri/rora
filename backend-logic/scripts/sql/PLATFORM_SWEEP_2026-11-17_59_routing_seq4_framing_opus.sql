-- Release 2.2.19i (owner brief I1), migration 59: Verse setup's writing step (framing) on Claude Opus 5.5 (forward).
--
-- Owner, 17 Nov 2026: "Lets move the writing step to opus then". The 2.2.19h B2 eval found the models differ only in
-- writing (all Opus vs the live split: writing +0.25 of 5, 95% interval +0.03 to +0.47), at most about +US$0.013 per
-- Verse. Data only; no table, column, index, function, trigger or grant changes.
--   Routing revision 4, ACTIVATED in this transaction: revision 3's rules with one change,
--   translation.framing -> anthropic/deep (claude-opus-5-5) instead of anthropic/balanced (claude-sonnet-5-5).
--   recipe and structure stay deep, overrides stays balanced, observability is unchanged. The effort each step runs
--   at is the planner's (PLANNER_EFFORT; framing high from the 2.2.19i API). Revision 3 is superseded, kept as the
--   rollback (re-arm it with the rollback file).
-- The API reads the active revision within 30 s. Activation names the platform's root privileged account (found by
-- tier, never by name): performed by the server release agent under the owner's 17 Nov 2026 brief, as the note says.
-- Verify: PLATFORM_SWEEP_2026-11-17_59_routing_seq4_framing_opus.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-17_59_routing_seq4_framing_opus.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $m59$
DECLARE
  root uuid;
  r3 uuid;
  r4 uuid;
  n int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.intelligence_routing_revisions WHERE revision_seq = 4) THEN
    RAISE EXCEPTION 'm59_precondition: already applied (routing seq 4 exists)';
  END IF;
  SELECT id INTO r3 FROM public.intelligence_routing_revisions WHERE revision_seq = 3 AND status = 'active';
  IF r3 IS NULL THEN RAISE EXCEPTION 'm59_precondition: routing revision 3 is not the active one'; END IF;
  SELECT count(*) INTO n FROM public.intelligence_routing_rules
   WHERE revision_id = r3 AND workload = 'translation' AND call_role = 'framing'
     AND provider_id = 'anthropic' AND model_policy_key = 'balanced' AND enabled;
  IF n <> 1 THEN RAISE EXCEPTION 'm59_precondition: revision 3 does not route translation.framing to anthropic/balanced'; END IF;
  SELECT id INTO root FROM public.privileged_accounts
   WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
  IF root IS NULL THEN RAISE EXCEPTION 'm59_precondition: no active root privileged account'; END IF;

  INSERT INTO public.intelligence_routing_revisions (revision_seq, status, note, created_by_privileged_account_id)
  VALUES (4, 'draft',
    'Seq 4 (release 2.2.19i, 17 Nov 2026): revision 3 with translation.framing -> anthropic/deep (claude-opus-5-5), '
    || 'the writing step on Opus per the 2.2.19h B2 eval; recipe and structure deep, overrides balanced, '
    || 'observability unchanged. Created and armed by the server release agent under the owner''s 17 Nov 2026 brief.',
    root)
  RETURNING id INTO r4;
  -- Revision 3's rules, copied, with framing on deep.
  INSERT INTO public.intelligence_routing_rules (revision_id, workload, call_role, provider_id, model_policy_key, enabled)
  SELECT r4, workload, call_role, provider_id,
         CASE WHEN workload = 'translation' AND call_role = 'framing' THEN 'deep' ELSE model_policy_key END,
         enabled
    FROM public.intelligence_routing_rules WHERE revision_id = r3;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> (SELECT count(*) FROM public.intelligence_routing_rules WHERE revision_id = r3) THEN
    RAISE EXCEPTION 'm59: rule copy count mismatch';
  END IF;

  UPDATE public.intelligence_routing_revisions SET status = 'superseded', superseded_at = clock_timestamp() WHERE id = r3;
  UPDATE public.intelligence_routing_revisions
     SET status = 'active', activated_at = clock_timestamp(), activated_by_privileged_account_id = root
   WHERE id = r4;
  RAISE NOTICE 'migration_59_applied routing_seq=4 active (framing deep), %', n || ' rules';
END $m59$;
COMMIT;
