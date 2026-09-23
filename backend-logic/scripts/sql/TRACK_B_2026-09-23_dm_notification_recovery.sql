-- Phase 6 construction only: apply to isolated fixtures here. Production release
-- requires shared review and migration BEFORE code, even when push is disabled.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- Preserve the existing vocabulary constraint rather than replacing other
-- tracks' additions. New events have their own race-safe, partial identity.
do $$ declare old_expression text; begin
  select pg_get_expr(conbin, conrelid) into old_expression from pg_constraint
    where conrelid='public.inbox_events'::regclass and conname='inbox_events_valid_event_type';
  if old_expression is null then raise exception 'inbox vocabulary prerequisite missing'; end if;
  if position('direct_message_received' in old_expression)=0 then
    alter table public.inbox_events drop constraint inbox_events_valid_event_type;
    execute 'alter table public.inbox_events add constraint inbox_events_valid_event_type check (('
      ||old_expression||') or event_type = ''direct_message_received'')';
  end if;
end $$;
create unique index if not exists inbox_dm_notification_identity
  on public.inbox_events(idempotency_key) where event_type='direct_message_received';

create table if not exists public.main_message_notification_jobs (
  message_id bigint primary key references public.main_messages(id) on delete cascade,
  user_id bigint not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '4 hours',
  state text not null default 'pending' check(state in ('pending','processing','done','failed')),
  attempts integer not null default 0 check(attempts between 0 and 6),
  next_attempt_at timestamptz not null default now(),
  lease_owner uuid,
  lease_until timestamptz,
  last_error_code text check(length(last_error_code)<=80)
);
alter table public.main_message_notification_jobs enable row level security;
revoke all on public.main_message_notification_jobs from public, anon, authenticated;
grant select,insert,update,delete on public.main_message_notification_jobs to service_role;
create index if not exists main_message_notification_due
  on public.main_message_notification_jobs(next_attempt_at) where state in ('pending','processing');

create or replace function public.enqueue_main_message_notification_v1() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$ begin
  -- Deliberately no historical backfill. The trigger is the rollout cutoff.
  insert into public.main_message_notification_jobs(message_id,user_id) values(new.id,new.sender_id);
  return new;
end $$;
drop trigger if exists main_message_notification_commit on public.main_messages;
create trigger main_message_notification_commit after insert on public.main_messages
  for each row execute function public.enqueue_main_message_notification_v1();

create or replace function public.claim_main_message_notifications_v1(p_owner uuid,p_limit integer default 25,p_message_id bigint default null)
returns setof public.main_message_notification_jobs language plpgsql security definer
set search_path=pg_catalog,public as $$ begin
  delete from public.main_message_notification_jobs where expires_at < now()-interval '20 hours';
  update public.main_message_notification_jobs set state='failed',lease_owner=null,lease_until=null,
    last_error_code='budget_expired' where state in ('pending','processing')
    and (expires_at<=now() or (attempts>=6 and coalesce(lease_until,now())<=now()));
  return query with due as (
    select message_id from public.main_message_notification_jobs
    where (p_message_id is null or message_id=p_message_id) and attempts<6 and expires_at>now()
      and ((state='pending' and next_attempt_at<=now()) or (state='processing' and lease_until<=now()))
    order by next_attempt_at,message_id for update skip locked limit least(greatest(p_limit,1),100)
  ) update public.main_message_notification_jobs j set state='processing', attempts=j.attempts+1,
    lease_owner=p_owner,lease_until=now()+interval '60 seconds'
    from due where j.message_id=due.message_id returning j.*;
end $$;
create or replace function public.finish_main_message_notification_v1(p_message_id bigint,p_owner uuid,p_success boolean)
returns void language sql security definer set search_path=pg_catalog,public as $$
  update public.main_message_notification_jobs set
    state=case when p_success then 'done' when attempts>=6 or expires_at<=now() then 'failed' else 'pending' end,
    next_attempt_at=now()+make_interval(secs=>least(600,20*(2^attempts)::integer)),
    last_error_code=case when p_success then null else 'notification_authority_or_write_unavailable' end,
    lease_owner=null,lease_until=null
  where message_id=p_message_id and lease_owner=p_owner and state='processing';
$$;
revoke all on function public.enqueue_main_message_notification_v1() from public,anon,authenticated;
revoke all on function public.claim_main_message_notifications_v1(uuid,integer,bigint) from public,anon,authenticated;
revoke all on function public.finish_main_message_notification_v1(bigint,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_main_message_notifications_v1(uuid,integer,bigint) to service_role;
grant execute on function public.finish_main_message_notification_v1(bigint,uuid,boolean) to service_role;
-- Catalog-only release gate. No data reads or mutations.
create or replace function public.mobile_release_prerequisites_v1() returns text[]
language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(array_agg(name),array[]::text[]) from (
    select name from unnest(array['public.push_installations','public.push_deliveries','public.main_message_notification_jobs',
      'public.inbox_dm_notification_identity']) name where to_regclass(name) is null
    union all
    select name from unnest(array['push_claim_deliveries_v1','push_reclaim_expired_leases_v1',
      'push_complete_delivery_v1','push_fail_delivery_v1','push_suppress_delivery_v1','push_expire_deliveries_v1',
      'push_delivery_health_v1','claim_main_message_notifications_v1','finish_main_message_notification_v1',
      'purge_account_database_v2']) name where not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.proname=name and n.nspname='public')
    union all select 'main_message_notification_commit' where not exists(select 1 from pg_trigger
      where tgrelid='public.main_messages'::regclass and tgname='main_message_notification_commit' and tgenabled<>'D')
  ) missing;
$$;
revoke all on function public.mobile_release_prerequisites_v1() from public,anon,authenticated;
grant execute on function public.mobile_release_prerequisites_v1() to service_role;
commit;
