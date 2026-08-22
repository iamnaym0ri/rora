-- Command Panel V2, Phase 7.2 §3.5 — the platform probe store.
--
-- The second platform-scoped durable evidence table in this program, and it is
-- deliberately the heartbeat's twin: same posture, same append-only grant, same
-- floored-slot identity, same retention walk. Two monitoring tables that
-- disagreed about any of those would be two things to reason about instead of
-- one.
--
-- ── WHY A NEW TABLE AND NOT A COORDINATE, WHICH IS THE TEMPTING ANSWER ─────
--
-- §3.4: "Do not let a probe silently become the only observer. If probe
-- observations and traffic observations fold into the same rows
-- indistinguishably, then a Verse with a probe always looks like a Verse with
-- traffic, and every rate this surface computes is diluted by a denominator
-- nobody experienced."
--
-- A 5c COORDINATE is exactly the wrong shape for that. A coordinate PARTITIONS
-- the whole-Verse row — that is its defining property, measured and relied on
-- in 5c §B1 — so `('observer','probe')` would place probe observations INSIDE
-- `('verse','all')`, which is the one row every rate in this surface is
-- computed from. The dilution would not be a risk to manage; it would be the
-- design.
--
-- The existing HEALTH ROWS fail for a second, independent reason:
-- verse_operational_rollups is keyed by verse_id and recipe_instance_id, and
-- these probes are platform-scoped. Storing them there needs a synthetic Verse,
-- which is the move Phase 7 §E1 refused for the heartbeat because it corrupts
-- the ownership model this program has preserved.
--
-- With its own table the constraint costs nothing to maintain: no code has to
-- REMEMBER not to fold probe rows into a Verse's denominator, because there is
-- no join that could.
--
-- ── WHAT A ROW IS ─────────────────────────────────────────────────────────
--
-- One declared substrate, checked once, at one scheduled slot, by one writer.
--
--   probe_key    which declared target — `database.primary`, `storage.media`, …
--   tick_at      the SLOT, floored to cadence_seconds. NOT the wall clock.
--   observed_at  when the check actually ran. observed_at - tick_at is
--                scheduler lateness, and the freshness contract measures age
--                from observed_at because that is when the substrate actually
--                answered.
--   outcome      available | degraded | unavailable. THREE, and `degraded` is
--                not a soft `unavailable`: a substrate that answers slowly is a
--                different fact from one that does not answer.
--   reason       a bounded token, and NEVER a raw driver message.
--   latency_ms   how long the check took.
--
-- ── THE THREE-STATE SHAPE, ENFORCED BY THE TABLE ──────────────────────────
--
-- `verse_operational_rollups_state_shape` taught this: the rule that a value
-- field is legal only in one state is worth enforcing in the schema, not only
-- in the service, because the schema is the layer no future writer can forget.
-- Here the analogue is that `available` carries no reason and everything else
-- must carry one — so an observation can never be simultaneously fine and
-- explained, or broken and unexplained.
--
-- ── THE CLAIM, VISIBLE IN THE SHAPE ───────────────────────────────────────
--
-- A row says A SHARED SUBSTRATE ANSWERED. It does not say that any particular
-- Verse's path, content or grants work, and there is no verse_id column for it
-- to pretend otherwise with. §3.3's cost argument is why: 51 active recipe
-- instances at this cadence would be 14,688 runs a day to answer four
-- questions.
--
-- ── COST AND RETENTION ────────────────────────────────────────────────────
--
-- 4 declared targets at a 300s cadence = 1,152 rows/day per writer; 90 days
-- ≈ 103,680 rows per writer. Platform-wide, NOT multiplied by Verses — which is
-- the entire point of probing the substrate once rather than once per Verse.
--
-- NINETY DAYS, AND SHORTER THAN THE HEARTBEAT'S 400 DELIBERATELY. 7.1 §H6
-- established that coverage cannot be retained for less time than the rows it
-- qualifies. That rule does not bind here and the difference is worth stating:
-- the heartbeat qualifies a HISTORICAL WINDOW — was every hour of the last 30
-- days observed? — while a probe attests the FRESHNESS OF ITS LATEST
-- OBSERVATION. Nothing reads probe history to qualify a 400-day measurement, so
-- retaining less of it makes nothing unknowable. 90 days matches the raw event
-- retention.
--
-- Idempotency: every CREATE is IF NOT EXISTS. A catalog read-back after
-- execution is still mandatory — IF NOT EXISTS cannot repair a pre-existing
-- table with a different shape.

begin;

create table if not exists public.platform_probe_observations (
  -- Which declared target. `text` with a format CHECK rather than an enum, for
  -- the reason 5a chose it for `service_key` and 7.1 for `writer_id`: an enum
  -- would make declaring a new substrate a migration.
  probe_key text not null,

  -- The scheduled slot, floored to cadence_seconds. Identity, so a retry, a
  -- double-armed timer or a clock nudge is an idempotent no-op rather than a
  -- second unit of evidence.
  tick_at timestamptz not null,

  -- Deployment/process identity. Several live instances probe the same
  -- substrate at one slot and each records its own answer, which is data worth
  -- keeping: one instance that cannot reach storage while two can is a
  -- different incident from a storage outage.
  writer_id text not null,

  observed_at timestamptz not null default now(),

  outcome text not null,
  reason text,
  latency_ms integer,

  cadence_seconds integer not null,
  release_id text,

  retain_until timestamptz not null,
  created_at timestamptz not null default now(),

  primary key (probe_key, tick_at, writer_id),

  constraint platform_probe_observations_key_format
    check (probe_key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),
  constraint platform_probe_observations_writer_id_format
    check (writer_id ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$'),
  constraint platform_probe_observations_release_id_format
    check (release_id is null or release_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,79}$'),
  constraint platform_probe_observations_outcome
    check (outcome in ('available', 'degraded', 'unavailable')),
  -- The three-state shape, enforced where no writer can forget it: `available`
  -- carries no explanation and everything else must carry one.
  constraint platform_probe_observations_reason_shape
    check (
      (outcome = 'available' and reason is null)
      or
      (outcome <> 'available' and reason is not null and length(reason) between 1 and 80)
    ),
  constraint platform_probe_observations_latency_nonnegative
    check (latency_ms is null or latency_ms >= 0),
  constraint platform_probe_observations_cadence_bounds
    check (cadence_seconds between 30 and 3600),
  -- The slot must actually BE a slot, for the reason the heartbeat gives: an
  -- unfloored wall clock gives every write its own microsecond, and a reader
  -- counting scheduled cycles would count writes instead.
  constraint platform_probe_observations_tick_is_slot
    check (extract(epoch from tick_at)::bigint % cadence_seconds = 0),
  constraint platform_probe_observations_retention_shape
    check (retain_until > tick_at)
);

-- The reader's only query shape: the newest observation for ONE probe key.
-- Phase 5c's rule — a cursor with no index on the column it seeks is not a
-- usable cursor — applies to a `limit 1` lookup just as much, and this read
-- happens on every diagnostics request.
create index if not exists platform_probe_observations_latest_idx
  on public.platform_probe_observations (probe_key, tick_at desc);

-- The retention walk, matching the partial-index shape used elsewhere.
create index if not exists platform_probe_observations_retention_idx
  on public.platform_probe_observations (retain_until);

-- Same posture as every table this program created: RLS enabled, ZERO policies,
-- explicit narrow service_role grants, anon and authenticated holding nothing.
-- A probe observation a browser could forge or erase is worse than none,
-- because a health claim would rest on it — and this plane's claims are
-- STRONGER than the traffic-only ones, so the evidence must be at least as
-- hard to tamper with.
alter table public.platform_probe_observations enable row level security;

revoke all privileges on table public.platform_probe_observations from anon;
revoke all privileges on table public.platform_probe_observations from authenticated;
revoke all privileges on table public.platform_probe_observations from service_role;

-- NO UPDATE. Observations are append-only facts; DELETE exists solely for the
-- retention walk. This is the grant-level expression of "immutable".
grant select, insert, delete on table public.platform_probe_observations to service_role;

comment on table public.platform_probe_observations is
  'Command Panel V2 Phase 7.2 platform probe observations. One row per (declared substrate, scheduled slot, writer). Attests that a SHARED SUBSTRATE answered — never that a particular Verse path, content or grant works. Append-only: service_role holds no UPDATE. Deliberately NOT a coordinate on verse_operational_rollups, so probe observations can never dilute a Verse rate denominator.';
comment on column public.platform_probe_observations.probe_key is
  'Which declared target was checked. Bounded by format rather than by enum so declaring a new substrate is not a migration.';
comment on column public.platform_probe_observations.tick_at is
  'The scheduled slot, floored to cadence_seconds. Identity, so a retry is idempotent rather than a second unit of evidence.';
comment on column public.platform_probe_observations.observed_at is
  'When the check actually ran. The freshness contract measures observation age from this, because this is when the substrate answered.';
comment on column public.platform_probe_observations.outcome is
  'available | degraded | unavailable. degraded is a substrate that answered past its declared slow threshold; it is not a soft unavailable.';
comment on column public.platform_probe_observations.reason is
  'A bounded closed-vocabulary token, never a raw driver message. NULL exactly when outcome is available, enforced by CHECK.';

notify pgrst, 'reload schema';

commit;
