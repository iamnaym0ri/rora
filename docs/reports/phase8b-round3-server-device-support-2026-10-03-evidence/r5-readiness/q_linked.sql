with hist as (
  select installation_id, array_agg(distinct user_id order by user_id) as delivered_to,
         min(created_at) as first_delivery, max(created_at) as last_delivery, count(*) as deliveries_all_time
  from public.push_deliveries where user_id in (28,30) group by installation_id
)
select left(pi.installation_id::text,8) as iid8,
       case when pi.user_id is null then null when pi.user_id in (28,30,50,54,64,78) then pi.user_id::text else 'other' end as user_now,
       pi.platform, pi.provider, pi.environment, pi.app_namespace, pi.protocol, pi.attachment_revision as rev,
       pi.attached_at, pi.detached_at, pi.detached_reason, pi.notifications_enabled as enabled,
       pi.disabled_at, pi.disabled_reason, pi.expires_at, pi.last_seen_at, pi.created_at,
       (pi.session_ref is not null) as has_session_ref,
       h.delivered_to, h.first_delivery, h.last_delivery, h.deliveries_all_time
from public.push_installations pi
left join hist h on h.installation_id = pi.installation_id
where (pi.user_id is null and pi.detached_at > now() - interval '7 days')
   or h.installation_id is not null
order by pi.last_seen_at desc nulls last
