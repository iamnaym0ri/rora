-- Rora Main Profile publication authority.
--
-- A Profile Verse post is a projection of a concrete self-Verse. Archiving or
-- removing that post must never archive/delete the Verse itself, and a Profile
-- audience override may narrow but never widen the Verse's canonical access.

begin;

create table if not exists public.profile_verse_publications (
  verse_id integer primary key references public.verses(verse_id) on delete cascade,
  owner_user_id bigint not null references public.rora(id) on delete cascade,
  audience text not null default 'self'
    check (audience in ('public', 'friends', 'self')),
  follows_verse_visibility boolean not null default true,
  status text not null default 'published'
    check (status in ('published', 'archived', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profile_verse_publications_owner_status_idx
  on public.profile_verse_publications (owner_user_id, status, verse_id desc);

create or replace function public.profile_verse_default_audience(p_visibility text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case lower(coalesce(p_visibility, 'private'))
    when 'public' then 'public'
    when 'unlisted' then 'friends'
    when 'invite_only' then 'friends'
    else 'self'
  end;
$$;

-- This is the final database guard, including writes that bypass the HTTP
-- service. It derives owner identity from `verses` and rejects any audience
-- that would make the Profile card broader than the Verse itself.
create or replace function public.validate_profile_verse_publication()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_owner_user_id bigint;
  v_visibility text;
  v_is_predefined boolean;
  v_max_audience text;
begin
  if tg_op = 'UPDATE' and (new.verse_id <> old.verse_id or new.owner_user_id <> old.owner_user_id) then
    raise exception 'Profile publication identity is immutable';
  end if;

  select owner_user_id, visibility, coalesce(is_predefined, false)
    into v_owner_user_id, v_visibility, v_is_predefined
    from public.verses
   where verse_id = new.verse_id;

  if not found or v_owner_user_id is null or v_is_predefined then
    raise exception 'Profile publication requires an owned self-Verse';
  end if;
  if new.owner_user_id <> v_owner_user_id then
    raise exception 'Profile publication owner must match Verse owner';
  end if;

  v_max_audience := public.profile_verse_default_audience(v_visibility);
  if new.follows_verse_visibility then
    new.audience := v_max_audience;
  elsif (case new.audience when 'public' then 3 when 'friends' then 2 else 1 end)
      > (case v_max_audience when 'public' then 3 when 'friends' then 2 else 1 end) then
    raise exception 'Profile publication audience cannot exceed Verse access';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profile_verse_publication_guard on public.profile_verse_publications;
create trigger profile_verse_publication_guard
before insert or update
on public.profile_verse_publications
for each row execute function public.validate_profile_verse_publication();

-- Every owned self-Verse becomes a published Profile post by default. Existing
-- explicit audience/status choices survive subsequent Verse edits; inherited
-- audiences follow the canonical Verse setting. Canonical visibility changes
-- also narrow a custom override when necessary.
create or replace function public.sync_profile_verse_publication()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_default_audience text;
begin
  if new.owner_user_id is null or coalesce(new.is_predefined, false) then
    delete from public.profile_verse_publications where verse_id = new.verse_id;
    return new;
  end if;

  v_default_audience := public.profile_verse_default_audience(new.visibility);
  insert into public.profile_verse_publications (
    verse_id,
    owner_user_id,
    audience,
    follows_verse_visibility,
    status
  ) values (
    new.verse_id,
    new.owner_user_id,
    v_default_audience,
    true,
    'published'
  )
  on conflict (verse_id) do update
    set owner_user_id = excluded.owner_user_id,
        audience = case
          when profile_verse_publications.follows_verse_visibility then excluded.audience
          when (case profile_verse_publications.audience when 'public' then 3 when 'friends' then 2 else 1 end)
             > (case excluded.audience when 'public' then 3 when 'friends' then 2 else 1 end)
            then excluded.audience
          else profile_verse_publications.audience
        end;
  return new;
end;
$$;

drop trigger if exists profile_verse_publication_sync on public.verses;
create trigger profile_verse_publication_sync
after insert or update of owner_user_id, visibility, is_predefined
on public.verses
for each row execute function public.sync_profile_verse_publication();

insert into public.profile_verse_publications (
  verse_id,
  owner_user_id,
  audience,
  follows_verse_visibility,
  status
)
select
  verse_id,
  owner_user_id,
  public.profile_verse_default_audience(visibility),
  true,
  'published'
from public.verses
where owner_user_id is not null
  and coalesce(is_predefined, false) = false
on conflict (verse_id) do nothing;

alter table public.profile_verse_publications enable row level security;

revoke insert, delete on table public.profile_verse_publications from authenticated;
grant select, update on table public.profile_verse_publications to authenticated;
grant select, insert, update, delete on table public.profile_verse_publications to service_role;

drop policy if exists profile_verse_publications_owner on public.profile_verse_publications;
drop policy if exists profile_verse_publications_owner_read on public.profile_verse_publications;
drop policy if exists profile_verse_publications_owner_update on public.profile_verse_publications;
create policy profile_verse_publications_owner_read on public.profile_verse_publications
  for select to authenticated
  using (owner_user_id = public.get_app_user_id());
create policy profile_verse_publications_owner_update on public.profile_verse_publications
  for update to authenticated
  using (owner_user_id = public.get_app_user_id())
  with check (owner_user_id = public.get_app_user_id());

revoke all on function public.profile_verse_default_audience(text) from public, anon, authenticated;
grant execute on function public.profile_verse_default_audience(text) to service_role;
revoke all on function public.sync_profile_verse_publication() from public, anon, authenticated;
revoke all on function public.validate_profile_verse_publication() from public, anon, authenticated;

commit;
