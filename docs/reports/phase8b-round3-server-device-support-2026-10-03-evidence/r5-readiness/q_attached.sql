select left(pi.installation_id::text,8) as iid8, pi.user_id, pi.platform, pi.provider, pi.environment, pi.app_namespace,
       pi.protocol, pi.attachment_revision as rev, pi.attached_at, pi.detached_at, pi.detached_reason,
       pi.notifications_enabled as enabled, pi.disabled_at, pi.disabled_reason, pi.expires_at, pi.last_seen_at,
       pi.token_updated_at, pi.failure_count, pi.created_at, (pi.session_ref is not null) as has_session_ref,
       (pi.session_ref is not null and exists (select 1 from public.session s where s.sid = pi.session_ref)) as session_live,
       now() as db_now
from public.push_installations pi
where pi.user_id in (28,30)
order by pi.user_id, pi.last_seen_at desc
