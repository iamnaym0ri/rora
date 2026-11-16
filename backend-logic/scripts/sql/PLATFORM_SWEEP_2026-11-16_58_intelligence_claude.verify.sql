-- Release 2.2.19g, migration 58 verify (read-only).
\pset pager off
SELECT revision_seq, status, (activated_by_privileged_account_id IS NOT NULL) AS has_activator FROM public.intelligence_pricing_revisions ORDER BY 1;
SELECT p.revision_seq, count(*) AS rates, count(*) FILTER (WHERE r.model IN ('claude-opus-5-5','claude-sonnet-5-5','claude-opus-4-8')) AS new_rates
  FROM public.intelligence_pricing_rates r JOIN public.intelligence_pricing_revisions p ON p.id = r.revision_id GROUP BY 1 ORDER BY 1;
SELECT r.model, r.dimension, r.unit_rate FROM public.intelligence_pricing_rates r JOIN public.intelligence_pricing_revisions p ON p.id = r.revision_id
 WHERE p.status = 'active' AND r.model IN ('claude-opus-5-5','claude-sonnet-5-5') ORDER BY 1, 2;
SELECT revision_seq, status, activated_at IS NOT NULL AS armed FROM public.intelligence_routing_revisions ORDER BY 1;
SELECT r.revision_seq, x.workload, x.call_role, x.provider_id, x.model_policy_key FROM public.intelligence_routing_rules x
  JOIN public.intelligence_routing_revisions r ON r.id = x.revision_id WHERE r.revision_seq = 3 ORDER BY 2, 3;
