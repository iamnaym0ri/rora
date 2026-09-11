-- Canonical Verse birth timestamp.
--
-- `profile_verse_publications.created_at` is the time a Verse was published to
-- Main, not when the Verse itself was created. The profile-publication rollout
-- inserted existing rows together, so using that timestamp made every Verse
-- appear to have the same age. Preserve the original owner-membership birth
-- for existing self-Verses and let all future Verse inserts use the row default.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.verses
  add column if not exists created_at timestamptz;

with verse_birth as (
  select
    v.verse_id,
    coalesce(
      (
        select min(vm.created_at)
        from public.verse_memberships vm
        where vm.verse_id = v.verse_id
          and vm.user_id = v.owner_user_id
      ),
      (
        select min(sa.created_at)
        from public.verse_sub_accounts sa
        where sa.verse_id = v.verse_id
          and sa.user_id = v.owner_user_id
      ),
      (
        select min(ri.created_at)
        from public.verse_recipe_instances ri
        where ri.verse_id = v.verse_id
      ),
      (
        select min(p.created_at)
        from public.profile_verse_publications p
        where p.verse_id = v.verse_id
      ),
      now()
    ) as created_at
  from public.verses v
)
update public.verses v
   set created_at = birth.created_at
  from verse_birth birth
 where v.verse_id = birth.verse_id
   and v.created_at is null;

alter table public.verses
  alter column created_at set default now(),
  alter column created_at set not null;

create index if not exists verses_owner_created_idx
  on public.verses (owner_user_id, created_at desc, verse_id desc)
  where owner_user_id is not null;

comment on column public.verses.created_at is
  'Canonical Verse creation time. Distinct from profile publication, recipe migration, and membership reactivation timestamps.';

commit;
