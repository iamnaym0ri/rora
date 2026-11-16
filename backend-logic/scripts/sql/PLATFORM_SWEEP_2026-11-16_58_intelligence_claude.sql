-- Release 2.2.19g (owner brief B1, B2), migration 58: Verse assembly on the Claude API (forward).
--
-- Owner, 16 Nov 2026: "switch verse creation to claude api intead of chatgot", with the right Claude model for each
-- step. Data only; no table, column, index, function, trigger or grant changes.
--   1. Pricing revision 2, ACTIVATED: revision 1's 24 rates unchanged, plus Claude Opus 5.5, Claude Sonnet 5.5 and
--      Claude Opus 4.8 (a refusal-fallback target), so every assembly call, and any fallback, is valued. Per token,
--      USD, standard tier, from Anthropic's pricing (3 Nov 2026 model table): Opus 5.5 $4 / $20 per million, Sonnet 5.5
--      $2 / $10, Opus 4.8 $5 / $25; cache reads 0.05x input on the two 5.5 models and 0.1x on Opus 4.8; cache writes
--      1.25x (5 min) and 2x (1 h) input. No reasoning row: thinking tokens are billed as output.
--   2. Routing revision 3, as a DRAFT: translation.* -> anthropic (recipe and structure on policy `deep` =
--      claude-opus-5-5; overrides and framing on `balanced` = claude-sonnet-5-5, the laptop's recommended starting
--      point, brief B2); observability as revision 2; aesthetic naming has no rule (the legal input boundary refuses
--      it before any request, and Privacy r15 says Rora sends OpenAI nothing). It is armed by migration 58b, after the
--      API and the website carry release 2.2.19g.
-- Activation names the platform's root privileged account (found by tier, never by name): the activation was
-- performed by the server release agent under the owner's grant of 16 Nov 2026, as each revision's note says.
-- Verify: PLATFORM_SWEEP_2026-11-16_58_intelligence_claude.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-16_58_intelligence_claude.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $m58$
DECLARE
  root uuid;
  p1 uuid;
  p2 uuid;
  r2 uuid;
  r3 uuid;
  n int;
BEGIN
  IF EXISTS (SELECT 1 FROM public.intelligence_pricing_revisions WHERE revision_seq = 2)
     OR EXISTS (SELECT 1 FROM public.intelligence_routing_revisions WHERE revision_seq = 3) THEN
    RAISE EXCEPTION 'm58_precondition: already applied (pricing seq 2 or routing seq 3 exists)';
  END IF;
  SELECT id INTO root FROM public.privileged_accounts
   WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
  IF root IS NULL THEN RAISE EXCEPTION 'm58_precondition: no active root privileged account'; END IF;
  SELECT id INTO p1 FROM public.intelligence_pricing_revisions WHERE revision_seq = 1 AND status = 'active';
  IF p1 IS NULL THEN RAISE EXCEPTION 'm58_precondition: pricing revision 1 is not the active one'; END IF;
  SELECT count(*) INTO n FROM public.intelligence_pricing_rates WHERE revision_id = p1;
  IF n <> 24 THEN RAISE EXCEPTION 'm58_precondition: pricing revision 1 has % rates, expected 24', n; END IF;
  SELECT id INTO r2 FROM public.intelligence_routing_revisions WHERE revision_seq = 2 AND status = 'active';
  IF r2 IS NULL THEN RAISE EXCEPTION 'm58_precondition: routing revision 2 is not the active one'; END IF;

  -- 1. Pricing revision 2.
  INSERT INTO public.intelligence_pricing_revisions (revision_seq, status, currency, note)
  VALUES (2, 'draft', 'USD',
    'Release 2.2.19g (16 Nov 2026): revision 1''s rates plus Claude Opus 5.5, Claude Sonnet 5.5 and Claude Opus 4.8 '
    || '(refusal-fallback target), from Anthropic pricing (3 Nov 2026). Standard tier, USD per token. Activated by the '
    || 'server release agent under the owner''s 16 Nov 2026 grant.')
  RETURNING id INTO p2;
  INSERT INTO public.intelligence_pricing_rates (revision_id, provider, model, dimension, service_tier, unit_rate)
  SELECT p2, provider, model, dimension, service_tier, unit_rate FROM public.intelligence_pricing_rates WHERE revision_id = p1;
  INSERT INTO public.intelligence_pricing_rates (revision_id, provider, model, dimension, service_tier, unit_rate) VALUES
    (p2, 'anthropic', 'claude-opus-5-5',   'input',        NULL, 0.0000040000),
    (p2, 'anthropic', 'claude-opus-5-5',   'output',       NULL, 0.0000200000),
    (p2, 'anthropic', 'claude-opus-5-5',   'cachedInput',  NULL, 0.0000002000),
    (p2, 'anthropic', 'claude-opus-5-5',   'cacheWrite5m', NULL, 0.0000050000),
    (p2, 'anthropic', 'claude-opus-5-5',   'cacheWrite1h', NULL, 0.0000080000),
    (p2, 'anthropic', 'claude-sonnet-5-5', 'input',        NULL, 0.0000020000),
    (p2, 'anthropic', 'claude-sonnet-5-5', 'output',       NULL, 0.0000100000),
    (p2, 'anthropic', 'claude-sonnet-5-5', 'cachedInput',  NULL, 0.0000001000),
    (p2, 'anthropic', 'claude-sonnet-5-5', 'cacheWrite5m', NULL, 0.0000025000),
    (p2, 'anthropic', 'claude-sonnet-5-5', 'cacheWrite1h', NULL, 0.0000040000),
    (p2, 'anthropic', 'claude-opus-4-8',   'input',        NULL, 0.0000050000),
    (p2, 'anthropic', 'claude-opus-4-8',   'output',       NULL, 0.0000250000),
    (p2, 'anthropic', 'claude-opus-4-8',   'cachedInput',  NULL, 0.0000005000),
    (p2, 'anthropic', 'claude-opus-4-8',   'cacheWrite5m', NULL, 0.0000062500),
    (p2, 'anthropic', 'claude-opus-4-8',   'cacheWrite1h', NULL, 0.0000100000);
  UPDATE public.intelligence_pricing_revisions SET status = 'superseded' WHERE id = p1;
  UPDATE public.intelligence_pricing_revisions
     SET status = 'active', activated_at = clock_timestamp(), activated_by_privileged_account_id = root
   WHERE id = p2;

  -- 2. Routing revision 3, draft.
  INSERT INTO public.intelligence_routing_revisions (revision_seq, status, note, created_by_privileged_account_id)
  VALUES (3, 'draft',
    'Seq 3 (release 2.2.19g, 16 Nov 2026): Verse setup on the Claude API. translation.recipe and .structure -> '
    || 'anthropic/deep (claude-opus-5-5); .overrides and .framing -> anthropic/balanced (claude-sonnet-5-5), the '
    || 'brief''s recommended starting point pending the B2 eval; observability as seq 2; no aesthetic naming rule. '
    || 'Created by the server release agent under the owner''s 16 Nov 2026 grant.', root)
  RETURNING id INTO r3;
  INSERT INTO public.intelligence_routing_rules (revision_id, workload, call_role, provider_id, model_policy_key, enabled) VALUES
    (r3, 'translation',   'recipe',    'anthropic', 'deep',     true),
    (r3, 'translation',   'structure', 'anthropic', 'deep',     true),
    (r3, 'translation',   'overrides', 'anthropic', 'balanced', true),
    (r3, 'translation',   'framing',   'anthropic', 'balanced', true),
    (r3, 'observability', 'fast',      'anthropic', 'fast',     true),
    (r3, 'observability', 'reasoning', 'anthropic', 'balanced', true),
    (r3, 'observability', 'critical',  'anthropic', 'deep',     true);
  RAISE NOTICE 'migration_58_applied pricing_seq=2 routing_seq=3 (draft)';
END $m58$;
COMMIT;
