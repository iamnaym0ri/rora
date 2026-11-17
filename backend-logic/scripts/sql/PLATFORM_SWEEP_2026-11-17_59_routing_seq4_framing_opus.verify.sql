-- Release 2.2.19i, migration 59 verify (read-only).
\pset pager off
SELECT revision_seq, status, activated_at IS NOT NULL AS armed, (activated_by_privileged_account_id IS NOT NULL) AS has_activator,
       superseded_at IS NOT NULL AS superseded
  FROM public.intelligence_routing_revisions ORDER BY 1;
SELECT r.revision_seq, x.workload, x.call_role, x.provider_id, x.model_policy_key, x.enabled
  FROM public.intelligence_routing_rules x JOIN public.intelligence_routing_revisions r ON r.id = x.revision_id
 WHERE r.revision_seq IN (3, 4) ORDER BY 1, 2, 3;
-- The one difference between revisions 3 and 4, expected: translation.framing balanced -> deep.
SELECT a.workload, a.call_role, a.model_policy_key AS seq3, b.model_policy_key AS seq4
  FROM public.intelligence_routing_rules a
  JOIN public.intelligence_routing_revisions ra ON ra.id = a.revision_id AND ra.revision_seq = 3
  FULL JOIN (public.intelligence_routing_rules b JOIN public.intelligence_routing_revisions rb ON rb.id = b.revision_id AND rb.revision_seq = 4)
    ON b.workload = a.workload AND b.call_role IS NOT DISTINCT FROM a.call_role
 WHERE a.model_policy_key IS DISTINCT FROM b.model_policy_key OR a.provider_id IS DISTINCT FROM b.provider_id OR a.enabled IS DISTINCT FROM b.enabled;
