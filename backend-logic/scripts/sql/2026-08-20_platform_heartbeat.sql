-- Command Panel V2, Phase 7.1 §4 — the platform heartbeat store.
--
-- The first PLATFORM-SCOPED durable evidence in this program. Everything before
-- it is scoped to a Verse and a recipe generation; this is scoped to the
-- application itself, and that difference is the whole reason Phase 7 stopped
-- here rather than reusing a table.
--
-- ── WHY A NEW TABLE, RE-STATED SO IT IS NOT RE-LITIGATED ───────────────────
--
--   verse_operational_*      require a real verse_id and recipe_instance_id. A
--                            synthetic Verse to hold platform ticks would
--                            corrupt the ownership model.
--   system_settings          the tempting one. It was WORLD-WRITABLE when Phase 7
--                            looked (repaired in this same phase), and it is a
--                            settings table, not a tick log. The repair does not
--                            make it the right home; Phase 7's semantic objection
--                            stands on its own.
--   platform_emergency_state a singleton operator SWITCH. Monitoring evidence and
--                            an operator control must not share a record.
--   event_consumer_cursors   consumer POSITION, not tick history. Overloading it
--                            would make "consumer progress" and "process
--                            coverage" one field.
--
-- ── WHAT A ROW IS ─────────────────────────────────────────────────────────
--
-- One writer, alive, at one scheduled slot.
--
--   tick_at      the SLOT, floored to the cadence — NOT the wall clock at write.
--   observed_at  the actual instant the row was written. The difference between
--                the two is scheduler lateness, and keeping both is what lets a
--                reader distinguish "late" from "missing" without inferring.
--   writer_id    deployment/process identity.
--
-- WHY THE SLOT IS THE KEY. Counting observed slots must be exact, and a retry,
-- a double-armed timer or a clock nudge must not inflate coverage. With
-- (tick_at, writer_id) as the primary key, writing the same slot twice is an
-- idempotent no-op instead of a second unit of evidence.
--
-- ── THE §4.2 DECISION, VISIBLE IN THE SHAPE ───────────────────────────────
--
-- "At least one application instance alive" and "every expected instance alive"
-- are different claims, and the reader's vocabulary must match the one chosen.
--
-- THIS PHASE CLAIMS THE FIRST: at least one instance was alive at that slot.
--
-- Not a preference — the second claim is unanswerable here. Nothing in this
-- repository declares how many instances are expected: there is no replica
-- count, no instance registry, no fleet declaration anywhere for a reader to
-- compare against. A coverage answer that MEANT "at least one" while SOUNDING
-- like "all of them" is precisely the quiet overclaim this program exists to
-- prevent, so the reader's token is `at_least_one_instance` and its prose says
-- so in words.
--
-- The composite key still records multi-instance behaviour honestly: N live
-- instances write N rows at the same `tick_at`, each with its own `writer_id`.
-- So `count(distinct tick_at)` answers the claim actually made, and
-- `count(distinct writer_id)` is observable BESIDE it — present as data, never
-- silently promoted into the claim.
--
-- ── COST AND RETENTION ────────────────────────────────────────────────────
--
-- 300s cadence = 288 ticks/day per writer; 400 days ≈ 115,200 rows per writer.
-- Platform-wide, NOT multiplied by Verses.
--
-- 400 days matches the hourly operational rollup retention, which is the exact
-- range the health surface can ask about. Retaining coverage for LESS time than
-- the rows it qualifies would create a window where a measurement is readable
-- and its own coverage is not — a coverage gap manufactured by the coverage
-- table. A tick table with NO retention is the defect 5c found in the Discovery
-- Loop signal tables, so `retain_until` is NOT NULL and ages out on the same
-- walk as every other retained row in this program.
--
-- Idempotency: every CREATE is IF NOT EXISTS. A catalog read-back after
-- execution is still mandatory.

begin;

create table if not exists public.platform_heartbeats (
  -- The scheduled slot, floored to cadence_seconds. Immutable by grant: this
  -- table holds SELECT, INSERT and DELETE for service_role and no UPDATE, so a
  -- recorded tick cannot be rewritten after the fact. Evidence that can be
  -- edited is not evidence.
  tick_at timestamptz not null,

  -- Deployment/process identity. `text` with a format CHECK rather than an enum,
  -- for the reason 5a chose it for `service_key`: an enum would make a new
  -- deployment topology a migration.
  writer_id text not null,

  observed_at timestamptz not null default now(),
  cadence_seconds integer not null,

  -- Free-form, bounded, and deliberately NOT part of identity: the release or
  -- deployment a tick came from, when the platform exposes one. A reader may
  -- show it; nothing may branch on it.
  release_id text,

  retain_until timestamptz not null,
  created_at timestamptz not null default now(),

  primary key (tick_at, writer_id),

  constraint platform_heartbeats_writer_id_format
    check (writer_id ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$'),
  constraint platform_heartbeats_release_id_format
    check (release_id is null or release_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,79}$'),
  -- Bounded on both sides. A cadence of zero would make slot arithmetic divide
  -- by zero in the reader; a cadence of a day would make "coverage" meaningless.
  constraint platform_heartbeats_cadence_bounds
    check (cadence_seconds between 30 and 3600),
  -- The slot must actually BE a slot. Without this a writer could pass an
  -- unfloored wall clock and every tick would occupy its own microsecond, so
  -- `count(distinct tick_at)` would count writes rather than covered slots and
  -- coverage would read as complete no matter how many slots were missed.
  constraint platform_heartbeats_tick_is_slot
    check (extract(epoch from tick_at)::bigint % cadence_seconds = 0),
  constraint platform_heartbeats_retention_shape
    check (retain_until > tick_at)
);

-- The reader's only query shape: distinct slots in a time range, newest first.
-- Phase 5c's rule — a cursor with no index on the column it seeks is not a
-- usable cursor — applies to a coverage window just as much.
create index if not exists platform_heartbeats_tick_idx
  on public.platform_heartbeats (tick_at desc);

-- The retention walk, matching Phase 3's partial-index shape on
-- verse_operational_rollups.
create index if not exists platform_heartbeats_retention_idx
  on public.platform_heartbeats (retain_until);

-- Same posture as every table this program created, and now as system_settings:
-- RLS enabled, ZERO policies, explicit narrow service_role grants, anon and
-- authenticated holding nothing. A heartbeat a browser could forge or erase is
-- worse than none, because a health claim would rest on it.
alter table public.platform_heartbeats enable row level security;

revoke all privileges on table public.platform_heartbeats from anon;
revoke all privileges on table public.platform_heartbeats from authenticated;
revoke all privileges on table public.platform_heartbeats from service_role;

-- NO UPDATE. Ticks are append-only facts; DELETE exists solely for the
-- retention walk. This is the grant-level expression of "immutable".
grant select, insert, delete on table public.platform_heartbeats to service_role;

comment on table public.platform_heartbeats is
  'Platform-scoped liveness ticks on a fixed clock, independent of Verse traffic. One row per (slot, writer). Attests AT LEAST ONE application instance was alive at a slot — never that every expected instance was. Append-only: service_role holds no UPDATE.';
comment on column public.platform_heartbeats.tick_at is
  'The scheduled slot, floored to cadence_seconds. Identity, so a retry is idempotent and count(distinct tick_at) is a count of COVERED SLOTS rather than of writes.';
comment on column public.platform_heartbeats.observed_at is
  'When the row was actually written. observed_at - tick_at is scheduler lateness; keeping both is what separates late from missing.';
comment on column public.platform_heartbeats.writer_id is
  'Deployment/process identity. Several live instances produce several rows at one tick_at; count(distinct writer_id) is observable beside the claim and is never promoted into it.';

notify pgrst, 'reload schema';

commit;
