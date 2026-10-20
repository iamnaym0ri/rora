-- Rollback of MAIN-B5 round 3, D11. Not needed to roll the API back: the round-2
-- backend never writes or reads 'verse_join_accepted', and a wider CHECK
-- refuses nothing it writes.
--
-- Narrows the constraint back only while no 'verse_join_accepted' row exists.
-- It never deletes a notification: with rows present it stops and says so,
-- and removing them is a separate decision for the owner.
do $$ declare expression text; narrowed text; begin
  select pg_get_expr(conbin, conrelid) into expression from pg_constraint
    where conrelid='public.inbox_events'::regclass and conname='inbox_events_valid_event_type';
  if expression is null then raise exception 'inbox vocabulary constraint missing'; end if;
  if position('verse_join_accepted' in expression)=0 then return; end if;
  if exists (select 1 from public.inbox_events where event_type='verse_join_accepted') then
    raise exception 'verse_join_accepted notifications exist; the constraint stays (deleting them is an owner decision)';
  end if;
  narrowed := replace(expression, ' OR (event_type = ''verse_join_accepted''::text)', '');
  if position('verse_join_accepted' in narrowed)>0 then raise exception 'unexpected constraint shape; nothing changed'; end if;
  alter table public.inbox_events drop constraint inbox_events_valid_event_type;
  execute format('alter table public.inbox_events add constraint %I check (%s)', 'inbox_events_valid_event_type', narrowed);
end $$;
