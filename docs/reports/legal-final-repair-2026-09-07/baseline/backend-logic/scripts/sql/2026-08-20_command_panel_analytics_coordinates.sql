-- Command Panel V2, Phase 5c — analytics coordinates.
--
-- ONE TABLE IS TOUCHED: public.verse_operational_rollups.
-- `verse_operational_events` is NOT altered. Its coordinate rides in the
-- existing bounded `metadata` allowlist, because the only consumer of an
-- event-side coordinate is the hourly fold, which already reads the whole
-- affected bucket and can group in memory. That keeps 5a §I13's standing
-- warning — "if 5c changes that table's shape, serviceOutletModel.listOutletEvents
-- and serviceOutletProducers must be re-read" — discharged rather than managed.
--
-- WHAT A COORDINATE IS. Two columns, both in the primary key:
--
--   coordinate_kind   the dimension a row is sliced by
--   coordinate_key    the value within that dimension
--
--   ('verse', 'all')        the whole Verse — the row every writer wrote before
--                           this migration, and what the DEFAULTs preserve.
--   ('channel', '35')       one channel's share.
--   ('channel', 'none')     the part of the Verse that has NO value in this
--                           dimension. 60% of live chat messages carry a room
--                           and no channel; without this value the slices do not
--                           sum to the Verse total and the panel shows an
--                           arithmetic hole. `none` is reserved at the producer,
--                           not here, because it is a legal VALUE of a real
--                           dimension — it is `all` that is structurally
--                           reserved, by the coherence CHECK below.
--
-- WHY NOT A NULL. The pair is in the primary key and a nullable member of a
-- unique key does not behave under upsert — the same reason Phase 3 chose the
-- UTC-epoch sentinel for `bucket_start` on `current` rows rather than a nullable
-- column. Same problem, same answer, precedent already in this table.
--
-- WHY NOT jsonb. Phase 3's own report calls `aggregate jsonb` the compatibility
-- seam that is hardest to convert later. A second one on the same table, in the
-- primary key, would need an expression index and would make the PostgREST
-- `onConflict` inference target fragile — and that inference target is the
-- mechanism every rollup write depends on.
--
-- WHY NOT FOLDED INTO metric_key. It would pass the existing format CHECK, and
-- that is the trap: it destroys the enumeration the three-state rule depends on.
-- `expectedMetrics()` enumerates what SHOULD exist so a missing row can be
-- `unavailable`/`not_computed` rather than absent. With the coordinate in the
-- key, a Verse with eleven channels has eleven keys where the vocabulary
-- declares one, and "not computed" becomes indistinguishable from "no such
-- coordinate".
--
-- MEASURED BEFORE WRITING (2026-08-20): verse_operational_rollups 0 rows,
-- verse_operational_events 0 rows. The primary-key change below is therefore a
-- metadata operation. On a populated table it rewrites the index and revalidates,
-- and this is the last moment at which that is not true.
--
-- Idempotency: every ADD COLUMN is IF NOT EXISTS; every constraint is DROP IF
-- EXISTS then ADD; the primary key is recreated only when its current definition
-- lacks the coordinate columns. A full catalog read-back after execution is still
-- mandatory, because IF NOT EXISTS cannot repair drift.

begin;

-- ── 1. The two columns ──────────────────────────────────────────────────────
-- NOT NULL with a DEFAULT, so no existing writer can fail to satisfy them and
-- "no coordinate" has a value rather than needing a null. Checked deliberately
-- against the failure that made the Discovery Loop signal tables unusable for
-- operational events: there is no legitimate case here that cannot satisfy the
-- constraint, because the case that would have needed a null — "this item has no
-- value in this dimension" — is ('<dimension>', 'none'), an explicit value.

alter table public.verse_operational_rollups
  add column if not exists coordinate_kind text not null default 'verse';

alter table public.verse_operational_rollups
  add column if not exists coordinate_key text not null default 'all';

-- ── 2. Shape ────────────────────────────────────────────────────────────────
-- `text` with a format CHECK rather than an enum, for the reason 5a chose it for
-- `service_key`: an enum would make declaring the second dimension a migration,
-- which is exactly the defect this design exists to avoid.

alter table public.verse_operational_rollups
  drop constraint if exists verse_operational_rollups_coordinate_kind_format;
alter table public.verse_operational_rollups
  add constraint verse_operational_rollups_coordinate_kind_format
  check (coordinate_kind ~ '^[a-z][a-z0-9_]{0,31}$');

alter table public.verse_operational_rollups
  drop constraint if exists verse_operational_rollups_coordinate_key_format;
alter table public.verse_operational_rollups
  add constraint verse_operational_rollups_coordinate_key_format
  check (coordinate_key ~ '^[a-z0-9][a-z0-9_.:-]{0,79}$');

-- The unsliced sentinel cannot be half-written: 'verse' appears with 'all' and
-- with nothing else, and 'all' appears with 'verse' and with nothing else. That
-- second direction is what reserves the token — a dimension can never emit a
-- natural value of 'all', because the row would be refused.
alter table public.verse_operational_rollups
  drop constraint if exists verse_operational_rollups_coordinate_shape;
alter table public.verse_operational_rollups
  add constraint verse_operational_rollups_coordinate_shape
  check ((coordinate_kind = 'verse') = (coordinate_key = 'all'));

-- ── 3. The primary key ──────────────────────────────────────────────────────
-- The rollup's primary key IS its identity, and a coordinate is part of what
-- identifies a row. Extending the key is what makes an unsliced row and its
-- slices coexist instead of overwriting each other through the same upsert
-- conflict target.
--
-- Guarded so a second run is a no-op rather than an error: pg_get_constraintdef
-- is compared for the coordinate columns before anything is dropped.

do $$
declare
  current_def text;
begin
  select pg_get_constraintdef(oid) into current_def
  from pg_constraint
  where conrelid = 'public.verse_operational_rollups'::regclass
    and contype = 'p';

  if current_def is null or position('coordinate_kind' in current_def) = 0 then
    alter table public.verse_operational_rollups
      drop constraint if exists verse_operational_rollups_pkey;
    alter table public.verse_operational_rollups
      add constraint verse_operational_rollups_pkey primary key (
        verse_id,
        recipe_instance_id,
        metric_key,
        bucket_kind,
        bucket_start,
        coordinate_kind,
        coordinate_key
      );
  end if;
end
$$;

-- ── 4. One index, with a named consumer ─────────────────────────────────────
-- The `rollups` DATA CLASS producer reads CLOSED buckets for a Verse, ordered by
-- bucket_start, WITHOUT a recipe instance — a service does not know what recipe
-- it is drawing from, so it cannot supply one. Phase 3's
-- `scope_history_idx (verse_id, recipe_instance_id, bucket_kind, bucket_start)`
-- puts two columns the class producer cannot constrain between `verse_id` and
-- the column it seeks on, so that index degenerates to a scan of every row the
-- Verse owns — on every pull, every ten seconds.
--
-- This is the same justification 5b gave for its outlet index: a cursor with no
-- index on the column it seeks is not a usable cursor.
--
-- No index is added for the coordinate columns themselves. The panel read
-- already fetches every row for a (verse, instance) and filters in JS, so a
-- coordinate index would have no query that needs it. It can be added the day
-- one does.

create index if not exists verse_operational_rollups_class_cursor_idx
  on public.verse_operational_rollups (verse_id, bucket_start, metric_key)
  where bucket_kind <> 'current';

-- ── 5. Comments ─────────────────────────────────────────────────────────────

comment on column public.verse_operational_rollups.coordinate_kind is
  'The dimension this row is sliced by. ''verse'' means the row is not sliced; it is the whole-Verse total and is paired with coordinate_key = ''all''.';
comment on column public.verse_operational_rollups.coordinate_key is
  'The value within coordinate_kind. ''all'' is reserved for the unsliced row by CHECK. ''none'' is the reserved producer-side value for the part of a Verse that has no value in this dimension, so that slices sum to the whole.';

-- ── 6. PostgREST ────────────────────────────────────────────────────────────
-- 5b's lesson, applied preventively: PostgREST caches a schema without a new
-- column, and every rollup write names these two columns in an `onConflict`
-- inference target. A stale cache is a 42P10 on the first write, not a read
-- error, so it would surface as a broken panel rather than a broken migration.

notify pgrst, 'reload schema';

commit;
