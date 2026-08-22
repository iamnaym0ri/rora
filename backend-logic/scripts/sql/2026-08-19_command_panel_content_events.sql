-- Command Panel V2, Phase 5b — content events + a monotonic ordering key.
--
-- ONE reviewed migration, four objects, all on tables that hold ZERO rows.
--
-- 1. public.verse_operational_events.event_family CHECK widened to admit
--    'content'. Phase 3 deliberately made the families a database CHECK and
--    extending them a reviewed migration rather than allowing arbitrary domain
--    reuse; this is that review. Widening a CHECK rewrites no row and
--    invalidates no existing data — the allowed set only grows, so every row
--    that satisfied the old constraint satisfies the new one.
--
-- 2. public.verse_operational_events.event_seq — a monotonic bigint identity.
--    5a §I8: `created_at` is not monotonic with visibility, its cursor needs a
--    (timestamp, uuid) pair, and two rows can share a timestamp so the uuid
--    half orders by something that is not insertion order at all. An identity
--    column gives a TOTAL, STABLE order that cannot tie and cannot move
--    backwards when the clock does, and collapses the cursor to one integer.
--
--    WHAT IT DOES NOT DO, stated because the brief overstates it: a sequence is
--    allocated at INSERT and becomes visible at COMMIT, so a long transaction
--    can still make seq 100 visible after seq 101. The safety horizon therefore
--    STAYS. What the sequence buys is ordering, not visibility — plus the
--    ability to SEE a hole, which timestamps can never give.
--
--    GENERATED ALWAYS, not BY DEFAULT: the application must not be able to
--    write a position. That is the same property as "the Verse holds the
--    cursor", one layer down.
--
-- 3. An index on (verse_id, event_family, event_seq). This is a THIRD object
--    beyond the two changes the brief names, and it is called out rather than
--    slipped in: it is the exact shape of the outlet's producer read, which is
--    Verse-scoped and family-filtered and deliberately carries no recipe
--    coordinate — so none of Phase 3's three existing indexes (all led by
--    verse_id, recipe_instance_id) can serve it. A sequence cursor with no
--    index on the sequence is not a usable cursor.
--
-- 4. public.verse_service_taps gains cursor_seq / served_through_seq. Storing
--    an integer position requires somewhere to store it. 5a's timestamp columns
--    are KEPT and still written: retention is time-based, so the replay window
--    and gap logic must stay time-based, and the panel still shows a real
--    timestamp. Only ORDER and POSITION move to the sequence.
--
-- BACKFILL: none, and none is possible to get wrong. Both tables hold zero rows
-- (verified in preflight and again in the read-back), so "what is an existing
-- row's sequence" has no instances, and no cursor can be affected because no
-- tap exists.
--
-- IDEMPOTENCY: every statement is guarded. `IF NOT EXISTS` cannot repair drift,
-- so a full catalog read-back after apply is mandatory and is what
-- `applyCommandPanelContentEvents.mjs verify` performs.
--
-- ROLLBACK (destructive, NOT authorized and NOT executed here):
--   alter table public.verse_service_taps drop column served_through_seq;
--   alter table public.verse_service_taps drop column cursor_seq;
--   drop index if exists public.verse_operational_events_outlet_seq_idx;
--   alter table public.verse_operational_events drop column event_seq;
--   alter table public.verse_operational_events
--     drop constraint verse_operational_events_family;
--   alter table public.verse_operational_events add constraint
--     verse_operational_events_family
--     check (event_family in ('activity','entity','health','command'));

begin;

-- ─── 1. content joins the closed family vocabulary ──────────────────────────
alter table public.verse_operational_events
  drop constraint if exists verse_operational_events_family;
alter table public.verse_operational_events
  add constraint verse_operational_events_family
  check (event_family in ('activity', 'entity', 'health', 'command', 'content'));

-- ─── 2. the monotonic ordering key ──────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'verse_operational_events'
      and column_name = 'event_seq'
  ) then
    alter table public.verse_operational_events
      add column event_seq bigint generated always as identity;
  end if;
end $$;

-- A position must be unique or it is not a position.
create unique index if not exists verse_operational_events_seq_uidx
  on public.verse_operational_events (event_seq);

-- ─── 3. the outlet's producer read ──────────────────────────────────────────
-- Verse + family + sequence range, in that order, because that is exactly the
-- predicate `listOutletEvents` issues. It carries no recipe coordinate on
-- purpose: a service does not know what recipe it is drawing from.
create index if not exists verse_operational_events_outlet_seq_idx
  on public.verse_operational_events (verse_id, event_family, event_seq);

comment on column public.verse_operational_events.event_seq is
  'Monotonic insertion order. GENERATED ALWAYS: the application cannot write a position. Total and stable, but allocated at INSERT and visible at COMMIT, so the outlet safety horizon still applies.';

-- ─── 4. the tap stores an integer position ──────────────────────────────────
alter table public.verse_service_taps
  add column if not exists cursor_seq bigint;
alter table public.verse_service_taps
  add column if not exists served_through_seq bigint;

-- A position is never negative, and an acknowledged position can never be ahead
-- of the batch it was acknowledged from.
alter table public.verse_service_taps
  drop constraint if exists verse_service_taps_seq_shape;
alter table public.verse_service_taps
  add constraint verse_service_taps_seq_shape
  check (
    (cursor_seq is null or cursor_seq >= 0)
    and (served_through_seq is null or served_through_seq >= 0)
    and (cursor_seq is null or served_through_seq is null or cursor_seq <= served_through_seq)
  );

comment on column public.verse_service_taps.cursor_seq is
  'Authoritative acknowledged position (verse_operational_events.event_seq). NULL means never pulled. cursor_at is retained beside it as the timestamp of that same row, because retention and the replay window are time-based.';
comment on column public.verse_service_taps.served_through_seq is
  'High-water mark of the last served batch. An acknowledgement must land at or below it.';

-- PostgREST caches the schema; a new column is invisible to the runtime client
-- until it reloads. Phase 3's own record is that the migration landing is not
-- the same fact as the runtime client being able to use it.
notify pgrst, 'reload schema';

commit;
