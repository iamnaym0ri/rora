-- Publish inbox_events to Supabase Realtime so the inbox badge stops polling.
--
-- Everything this needs already existed and lined up; only the publication
-- membership was missing:
--
--   * `inbox_events.user_id` is the recipient — a direct equality filter, no
--     join needed (unlike `main_messages`/`dm_messages`, which carry only
--     `thread_id` and a sender and so have nothing per-recipient to filter on)
--   * RLS is already owner-scoped: `owner_select USING (user_id = get_app_user_id())`
--   * the realtime JWT already carries `app_user_id`, and `get_app_user_id()`
--     reads exactly that claim
--
-- So RLS scopes the stream on its own: a subscriber is only ever sent rows
-- addressed to them, whether or not the client also passes a filter. The
-- client passes one anyway, to avoid paying for rows it would discard.
--
-- REPLICA IDENTITY stays DEFAULT: only INSERT is subscribed, and an INSERT
-- payload carries the full new row regardless. FULL would add WAL volume for
-- old-row images nothing reads.

begin;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'inbox_events'
  ) then
    alter publication supabase_realtime add table public.inbox_events;
  end if;
end
$$;

commit;
