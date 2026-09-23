-- Track B / Phase 7 — fair push recovery.
--
-- WRITTEN HERE, APPLIED TO ISOLATED FIXTURES ONLY. Like the two open Track B
-- migrations it follows, production application belongs to the integration
-- gate and must happen BEFORE the code that depends on it is deployed.
-- Apply order: push_delivery -> dm_notification_recovery -> this file.
--
-- ─── THE DEFECT ────────────────────────────────────────────────────────────
--
-- `reconcileMissedEvents` closes the gap between "the notification committed"
-- and "the push was queued". It read the OLDEST 200 notifications in a
-- fifteen-minute window and only THEN removed the ones already queued:
--
--     select ... from inbox_events
--      where created_at >= since and created_at < until
--      order by created_at limit 200;              -- <= budget spent here
--     ...then drop everything that already has a delivery row.
--
-- In ordinary operation the inline enqueue succeeds, so nearly every row in
-- that window already has a delivery. The limit is therefore spent on work
-- that is already done, the filter removes all 200, and the sweep returns
-- nothing — while a genuine hole sits at position 201 and is never reached.
-- It is not a size problem. Raising 200 to 2000 moves the cliff; it does not
-- remove it, because the budget is still spent before the filter runs.
--
-- ─── THE FIX ───────────────────────────────────────────────────────────────
--
-- Do the filtering in SQL, so the limit applies to work that actually needs
-- doing. The anti-join below is per (event, installation): an event counts as
-- recoverable only while some installation that SHOULD have been told still
-- has no row in the outbox. A suppressed, failed, expired or accepted row is
-- still a row, so terminal work can never be resurrected and can never
-- re-consume the budget.
--
-- ─── WHY `attached_at <= e.created_at` ─────────────────────────────────────
--
-- Reading coverage per installation is what makes partial fan-out recoverable
-- — and it is also what would let a phone that attached five minutes ago
-- collect every notification written before it existed, because it has no
-- delivery row for any of them. That is not recovery, that is backfill.
--
-- The rule is therefore: recovery may only queue what the INLINE path would
-- have queued at the moment the notification was written. An installation is
-- eligible for an event only if it was already attached to that account then.
-- `pushDispatchService.enqueueForInboxEvent` applies the same cut-off, so the
-- SQL predicate and the enqueue agree rather than one trusting the other.
--
-- ─── WHY THE RECIPIENT'S PREFERENCE IS CHECKED HERE TOO ────────────────────
--
-- An account with push switched off keeps producing notifications, and none of
-- them will ever get a delivery row. Left in the candidate set they are
-- permanent budget consumers: they come back every sweep, in created_at order,
-- ahead of the hole behind them. Filtering them in SQL is what stops one
-- ineligible recipient starving unrelated candidates. The JavaScript gate in
-- `accountPushEnabled` remains authoritative and runs again before any write;
-- this predicate exists to keep them out of the budget, not to decide policy.
-- `pushRecoveryContract.test.mjs` fails if the two drift apart.
--
-- ─── WHAT THIS STILL DOES NOT PROMISE ──────────────────────────────────────
--
-- Recovery remains bounded: a hole older than the lookback window is gone, and
-- nothing here is a throughput or delivery guarantee. It is a deliberate
-- window, documented in phase7-recovery-contract.md, not an unlimited sweep.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---------------------------------------------------------------------------
-- The sweep's read: notifications inside the window that are still missing
-- delivery coverage for at least one installation that should have had it.
--
-- Keyset pagination, because the caller pages through the window under a total
-- budget and must be able to resume exactly where it stopped. `(created_at,
-- id)` rather than `created_at` alone: notifications written in the same
-- fan-out share a timestamp to the microsecond often enough that a
-- timestamp-only cursor either loops on a tie or steps over one.
-- ---------------------------------------------------------------------------
create or replace function public.push_find_recoverable_events_v1(
  p_since timestamptz,
  p_until timestamptz,
  p_event_types text[],
  p_limit integer default 200,
  p_after_created_at timestamptz default null,
  p_after_id bigint default null
)
returns table (
  id bigint,
  user_id bigint,
  event_type text,
  created_at timestamptz,
  nav_target jsonb
)
language sql stable security definer set search_path = pg_catalog, public as $$
  select e.id, e.user_id::bigint, e.event_type, e.created_at, e.nav_target
    from public.inbox_events e
   where e.created_at >= p_since
     and e.created_at <  p_until
     and e.event_type = any (p_event_types)
     -- Resume point. `p_after_id` defaults to 0 so a caller that only has a
     -- timestamp still gets a well-defined, non-repeating cursor.
     and (
       p_after_created_at is null
       or (e.created_at, e.id) > (p_after_created_at, coalesce(p_after_id, 0))
     )
     -- The recipient still wants push at all. See the header.
     and exists (
       select 1 from public.rora_main_settings s
        where s.user_id = e.user_id
          and (s.settings #>> '{notifications,push,enabled}') = 'true'
     )
     -- Some device that should already have been told, still has not been.
     and exists (
       select 1 from public.push_installations i
        where i.user_id = e.user_id
          and i.disabled_at is null
          and i.notifications_enabled
          and i.expires_at > now()
          and i.attached_at is not null
          and i.attached_at <= e.created_at
          and not exists (
            select 1 from public.push_deliveries d
             where d.event_id = e.id
               and d.installation_id = i.installation_id
          )
     )
   order by e.created_at, e.id
   limit least(greatest(coalesce(p_limit, 200), 1), 1000);
$$;

comment on function public.push_find_recoverable_events_v1(timestamptz, timestamptz, text[], integer, timestamptz, bigint) is
  'Track B Phase 7: notifications in a bounded window still missing push delivery coverage for an installation that was already attached when they were written. Filters before it limits, so already-queued work cannot consume the recovery budget.';

revoke all on function public.push_find_recoverable_events_v1(timestamptz, timestamptz, text[], integer, timestamptz, bigint)
  from public, anon, authenticated;
grant execute on function public.push_find_recoverable_events_v1(timestamptz, timestamptz, text[], integer, timestamptz, bigint)
  to service_role;

-- ---------------------------------------------------------------------------
-- The release gate, extended.
--
-- `phase6-actions-v1` keeps meaning exactly what it meant, so a deployment
-- pinned to it is unaffected. `phase7-recovery-v1` means that plus the
-- function above — which is what the Phase 7 dispatcher calls, and what a
-- database carrying only the Phase 6 migration does not have. Asking for
-- `phase7-recovery-v1` there returns `schema_contract` from the OLD function
-- body and blocks the rollout, which is the point.
-- ---------------------------------------------------------------------------
create or replace function public.mobile_release_prerequisites_v1(required_contract text default 'phase7-recovery-v1') returns text[]
language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(array_agg(name),array[]::text[]) from (
    select 'schema_contract' as name
      where required_contract is distinct from 'phase6-actions-v1'
        and required_contract is distinct from 'phase7-recovery-v1'
    union all
    select name from unnest(array['public.push_installations','public.push_deliveries','public.main_message_notification_jobs',
      'public.inbox_dm_notification_identity','public.client_operation_receipts']) name where to_regclass(name) is null
    union all
    select name from unnest(array['push_claim_deliveries_v1','push_reclaim_expired_leases_v1',
      'push_complete_delivery_v1','push_fail_delivery_v1','push_suppress_delivery_v1','push_expire_deliveries_v1',
      'push_delivery_health_v1','claim_main_message_notifications_v1','finish_main_message_notification_v1',
      'purge_account_database_v2','record_client_operation_v1']) name where not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where p.proname=name and n.nspname='public')
    union all
    select 'push_find_recoverable_events_v1' where required_contract = 'phase7-recovery-v1'
      and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where p.proname='push_find_recoverable_events_v1' and n.nspname='public')
    union all select 'main_message_notification_commit' where not exists(select 1 from pg_trigger
      where tgrelid='public.main_messages'::regclass and tgname='main_message_notification_commit' and tgenabled<>'D')
    union all select 'record_client_operation:'||name from unnest(array['main_messages','rora_posts','rora_comments']) name
      where not exists(select 1 from pg_trigger where tgrelid=to_regclass('public.'||name)
        and tgname='record_client_operation' and tgenabled<>'D')
  ) missing;
$$;
revoke all on function public.mobile_release_prerequisites_v1(text) from public,anon,authenticated;
grant execute on function public.mobile_release_prerequisites_v1(text) to service_role;

commit;

-- ---------------------------------------------------------------------------
-- The window scan's index, created outside the transaction above.
--
-- `inbox_events` carries eight indexes and every one of them leads with
-- `user_id`, because every product read is "this person's inbox". The sweep is
-- the first reader that asks a question about the table as a whole — "what was
-- written in the last fifteen minutes" — and without this it is a sequential
-- scan of the whole notification history on every pass.
--
-- CONCURRENTLY, and deliberately after `commit`: `inbox_events` is a shared,
-- high-traffic Track A table and an ordinary CREATE INDEX holds a lock that
-- blocks every notification write for its duration. A concurrent build cannot
-- run inside a transaction block, so this must be the last statement and must
-- be run by a client that is not wrapping the file in one (psql without
-- `--single-transaction`). If it fails it leaves an INVALID index behind: drop
-- that index and re-run this statement rather than leaving it in place.
-- ---------------------------------------------------------------------------
create index concurrently if not exists inbox_events_push_recovery_idx
  on public.inbox_events (created_at, id);
