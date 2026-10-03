select left(installation_id::text,8) as iid8, user_id, category, state, coalesce(terminal_reason,'') as terminal_reason,
       count(*) as n, min(created_at) as first_at, max(created_at) as last_at, bool_or(outcome_uncertain) as any_uncertain
from public.push_deliveries
where created_at > now() - interval '24 hours'
group by 1,2,3,4,5 order by 1,2,3,4,5
