-- Command Panel V2, Phase 3 — operational telemetry event log + rollup.
--
-- This is intentionally a NEW substrate beside the Discovery Loop engagement
-- signal tables. It creates exactly two tables and does not alter, backfill, or
-- read from self_verse_signal_events / self_verse_target_signal_stats.
--
-- Retention is enforced by the application retention pass:
--   * raw events: hard-delete 90 days after created_at;
--   * hourly rollups: retain_until = bucket_start + 400 days;
--   * daily rollups: retain_until = bucket_start + 1095 days;
--   * current gauges: retain_until IS NULL and remain one bounded row per
--     metric/recipe instance while the Verse record is retained.
--
-- Idempotency: every CREATE uses IF NOT EXISTS. A schema read-back is still
-- mandatory after execution because IF NOT EXISTS cannot repair a pre-existing
-- table with a different shape.

begin;

create table if not exists public.verse_operational_events (
  id uuid primary key default gen_random_uuid(),

  -- Durable instance scope. recipe_instance_id is required because a Verse can
  -- migrate recipes and two generations must never share an aggregate. The
  -- emitting actor is deliberately NOT required: system events are legal.
  verse_id bigint not null,
  recipe_key text not null,
  recipe_instance_id uuid not null,

  -- event_family and target_type are the small, stable closed vocabulary.
  -- event_name and outcome are bounded namespaced/token vocabularies validated
  -- by the application, so Phase 7 can add a new named health observation
  -- without altering this table.
  event_family text not null,
  event_name text not null,
  target_type text not null,
  target_key text not null,
  outcome_class text not null,
  outcome text not null,

  -- Optional actor coordinates support unique-actor activity buckets. They are
  -- absent for system observations and age out with the 90-day raw event.
  actor_user_id bigint,
  actor_subaccount_id bigint,

  -- correlation_id makes a retried command-result submission idempotent. It is
  -- not a credential and must not contain user-authored content.
  correlation_id text,
  duration_ms integer,
  event_value bigint,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),

  constraint verse_operational_events_recipe_key_format
    check (recipe_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  constraint verse_operational_events_family
    check (event_family in ('activity', 'entity', 'health', 'command')),
  constraint verse_operational_events_name_format
    check (event_name ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
  constraint verse_operational_events_target_type
    check (target_type in ('verse', 'countable_entity', 'health_signal', 'command', 'platform_metric')),
  constraint verse_operational_events_target_key_length
    check (length(target_key) between 1 and 160),
  constraint verse_operational_events_outcome_class
    check (outcome_class in ('success', 'failure', 'degraded', 'unavailable', 'neutral')),
  constraint verse_operational_events_outcome_format
    check (outcome ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint verse_operational_events_correlation_length
    check (correlation_id is null or length(correlation_id) between 1 and 160),
  constraint verse_operational_events_duration_nonnegative
    check (duration_ms is null or duration_ms >= 0),
  constraint verse_operational_events_value_nonnegative
    check (event_value is null or event_value >= 0),
  constraint verse_operational_events_metadata_object
    check (jsonb_typeof(metadata) = 'object')
);

create index if not exists verse_operational_events_scope_time_idx
  on public.verse_operational_events
  (verse_id, recipe_instance_id, created_at desc);

create index if not exists verse_operational_events_fold_idx
  on public.verse_operational_events
  (verse_id, recipe_instance_id, event_family, target_type, target_key, created_at desc);

create index if not exists verse_operational_events_retention_idx
  on public.verse_operational_events (created_at);

create unique index if not exists verse_operational_events_correlation_uidx
  on public.verse_operational_events
  (verse_id, correlation_id, event_name, target_key)
  where correlation_id is not null;

create table if not exists public.verse_operational_rollups (
  verse_id bigint not null,
  recipe_key text not null,
  recipe_instance_id uuid not null,
  metric_family text not null,
  metric_key text not null,
  metric_kind text not null,

  -- current rows use the UTC Unix epoch sentinel. Hour/day rows use their UTC
  -- bucket start. Keeping bucket_start non-null makes the primary key simple
  -- and makes PostgREST upserts deterministic.
  bucket_kind text not null,
  bucket_start timestamptz not null,

  -- aggregate is internal storage, never returned raw by the HTTP read. The
  -- service wraps every numeric member in the inherited three-state contract.
  value_state text not null default 'ok',
  reason text,
  aggregate jsonb not null default '{}'::jsonb,
  sample_count bigint not null default 0,
  first_event_at timestamptz,
  last_event_at timestamptz,
  recomputed_at timestamptz not null default now(),
  retain_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (
    verse_id,
    recipe_instance_id,
    metric_key,
    bucket_kind,
    bucket_start
  ),

  constraint verse_operational_rollups_recipe_key_format
    check (recipe_key ~ '^[a-z][a-z0-9_-]{0,63}$'),
  constraint verse_operational_rollups_metric_family
    check (metric_family in ('entity', 'platform', 'moderation', 'activity', 'health', 'command')),
  constraint verse_operational_rollups_metric_key_format
    check (metric_key ~ '^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)+$'),
  constraint verse_operational_rollups_metric_kind
    check (metric_kind in ('gauge', 'counter', 'timestamp', 'state')),
  constraint verse_operational_rollups_bucket_kind
    check (bucket_kind in ('current', 'hour', 'day')),
  constraint verse_operational_rollups_value_state
    check (value_state in ('ok', 'unavailable', 'not_applicable')),
  constraint verse_operational_rollups_state_shape
    check (
      (value_state = 'ok' and reason is null)
      or
      (value_state <> 'ok' and reason is not null and aggregate = '{}'::jsonb)
    ),
  constraint verse_operational_rollups_aggregate_object
    check (jsonb_typeof(aggregate) = 'object'),
  constraint verse_operational_rollups_sample_count_nonnegative
    check (sample_count >= 0),
  constraint verse_operational_rollups_retention_shape
    check (
      (bucket_kind = 'current' and retain_until is null)
      or
      (bucket_kind <> 'current' and retain_until is not null)
    )
);

create index if not exists verse_operational_rollups_scope_history_idx
  on public.verse_operational_rollups
  (verse_id, recipe_instance_id, bucket_kind, bucket_start desc);

create index if not exists verse_operational_rollups_retention_idx
  on public.verse_operational_rollups (retain_until)
  where retain_until is not null;

-- Backend access is through the service-role client and a shared-authority HTTP
-- route. With RLS enabled and no public policy, browser/anon clients cannot
-- bypass that route and read another Verse's operational history directly.
alter table public.verse_operational_events enable row level security;
alter table public.verse_operational_rollups enable row level security;

-- Direct-pg migrations do not inherit the Supabase dashboard's API grants.
-- Grant only the operations the backend model performs; neither anon nor
-- authenticated receives a table grant or an RLS policy.
grant select, insert, delete
  on table public.verse_operational_events
  to service_role;
grant select, insert, update, delete
  on table public.verse_operational_rollups
  to service_role;

comment on table public.verse_operational_events is
  'Command Panel V2 operational observations; raw events retained 90 days; unrelated to Discovery Loop engagement signals.';
comment on table public.verse_operational_rollups is
  'Command Panel V2 current/hour/day operational aggregates; numeric members are exposed only through three-state envelopes.';
comment on column public.verse_operational_events.actor_user_id is
  'Optional. NULL is valid for system-emitted operational events.';
comment on column public.verse_operational_events.actor_subaccount_id is
  'Optional. NULL is valid for system-emitted operational events.';
comment on column public.verse_operational_rollups.aggregate is
  'Internal bounded JSON object of counts/timestamps. Never returned raw by the metric API.';

commit;
