-- MAIN-B5 round 3, D11 (C5-3.04, owner answer B1): the requester's
-- "<Verse> invitation request accepted" notification, `verse_join_accepted`.
--
-- One change: inbox_events.event_type also accepts 'verse_join_accepted'.
-- Additive and widening only: no row is rewritten or deleted (adding the CHECK
-- validates the existing rows, under a brief lock), and no grant, policy or
-- index changes. verse_join_requests needs nothing: its live
-- status CHECK already allows pending, approved, declined and cancelled
-- (catalog read 2026-10-20), and the silent-decline cool-down is read from
-- decided_at on the existing (verse_id, status, created_at) index.
--
-- The live constraint is extended rather than rewritten, so any value another
-- track has added survives (the TRACK_B 2026-09-23 pattern). Idempotent: a
-- second run changes nothing. Pre-approved under owner answer E3 (round 3).
do $$ declare old_expression text; begin
  select pg_get_expr(conbin, conrelid) into old_expression from pg_constraint
    where conrelid='public.inbox_events'::regclass and conname='inbox_events_valid_event_type';
  if old_expression is null then raise exception 'inbox vocabulary prerequisite missing'; end if;
  if position('verse_join_accepted' in old_expression)=0 then
    alter table public.inbox_events drop constraint inbox_events_valid_event_type;
    execute 'alter table public.inbox_events add constraint inbox_events_valid_event_type check (('
      ||old_expression||') or event_type = ''verse_join_accepted'')';
  end if;
end $$;
