-- =====================================================================
-- Recursive Security Closure — round 2: the membership oracle
-- =====================================================================
--
-- L23 was recorded as "OPEN, accepted by design": four SECURITY DEFINER RLS
-- helpers keep `anon` EXECUTE because 125 policies depend on them, and
-- `is_active_verse_member(verse_id, user_id)` therefore answers for ANY pair.
-- The brief asked for that acceptance to be re-examined rather than inherited.
--
-- IT WAS WRONG, and two measurements decide it:
--
--   1. EVERY policy call site passes `get_app_user_id()` as the user argument.
--      All six, without exception:
--        is_active_verse_member(verse_id, get_app_user_id())            x2
--        has_active_subaccount_for_versetype(get_app_user_id(), ...)    x1
--        shares_active_user_created_verse(get_app_user_id(), ...)       x1
--        is_active_chat_room_member(id, get_app_user_id())              x1
--        owns_verse_of_chat_room(room_id, get_app_user_id())            x2
--
--   2. THERE ARE NO APPLICATION CALL SITES AT ALL. Nothing in `backend-logic`
--      or `rora-frontend` calls any of them, by RPC or otherwise. They exist
--      solely to be invoked from policy bodies.
--
-- So a helper that refuses to answer about anyone but its own caller breaks
-- nothing that exists, and the guard can never fire on the RLS path — the
-- argument is already `get_app_user_id()` by construction.
--
-- The oracle, attempted before this artifact was written, as `anon`:
--   select is_active_verse_member(234, 28)  -> true
--   select is_active_verse_member(234, 217) -> false
-- An anonymous browser could walk the user id space and reconstruct the whole
-- membership graph of every private Verse one call at a time.
--
-- `get_app_user_id()` IS DELIBERATELY NOT CHANGED. It takes no argument and can
-- only report the caller's own id, so it discloses nothing the caller did not
-- already present. It is the one of the six that was never an oracle.
--
-- TWO OF THE FIVE ARE MINE. `is_active_chat_room_member` and
-- `owns_verse_of_chat_room` were added hours earlier in this same pass to break
-- L20's 42P17 recursion, and they were written in the shape the codebase
-- already used — which means the repair introduced two new oracles while
-- closing a different hole. They are guarded here alongside the three they
-- were copied from.
--
-- A guarded helper returns FALSE rather than raising, so a policy that somehow
-- reached it with another user's id fails CLOSED.
--
-- Idempotent. Safe to re-run.

begin;

create or replace function public.is_active_verse_member(p_verse_id bigint, p_user_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select p_user_id is not distinct from public.get_app_user_id()
     and exists (
       select 1 from public.verse_memberships vm
        where vm.verse_id = p_verse_id
          and vm.user_id = p_user_id
          and vm.status = 'active'
     );
$fn$;

create or replace function public.has_active_subaccount_for_versetype(p_user_id bigint, p_versetype text)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select p_user_id is not distinct from public.get_app_user_id()
     and exists (
       select 1 from public.verse_sub_accounts sa
        where sa.user_id = p_user_id
          and sa.versetype = p_versetype
          and sa.deactivated_at is null
     );
$fn$;

-- The VIEWER is the caller here; the target is deliberately someone else, which
-- is the whole point of the function. Guarding the viewer keeps the comparison
-- honest: you may ask whether YOU share a Verse with someone, not whether two
-- other people do.
create or replace function public.shares_active_user_created_verse(p_viewer_user_id bigint, p_target_user_id bigint, p_versetype text)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select p_viewer_user_id is not distinct from public.get_app_user_id()
     and exists (
       select 1
         from public.verse_memberships target_vm
         join public.verses target_v on target_v.verse_id = target_vm.verse_id
         join public.verse_memberships self_vm on self_vm.verse_id = target_vm.verse_id
        where target_vm.user_id = p_target_user_id
          and target_vm.status = 'active'
          and target_v.template_key = p_versetype
          and self_vm.user_id = p_viewer_user_id
          and self_vm.status = 'active'
     );
$fn$;

create or replace function public.is_active_chat_room_member(p_room_id bigint, p_user_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select p_user_id is not distinct from public.get_app_user_id()
     and exists (
       select 1 from public.verse_chat_room_members m
        where m.room_id = p_room_id and m.user_id = p_user_id and m.status = 'active'
     );
$fn$;

create or replace function public.owns_verse_of_chat_room(p_room_id bigint, p_user_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select p_user_id is not distinct from public.get_app_user_id()
     and exists (
       select 1 from public.verse_chat_rooms r
         join public.verses v on v.verse_id = r.verse_id
        where r.id = p_room_id and v.owner_user_id = p_user_id
     );
$fn$;

-- `CREATE OR REPLACE FUNCTION` PRESERVES THE EXISTING ACL, so the grants are
-- restated rather than assumed — and PUBLIC's default EXECUTE is revoked
-- explicitly. Hardening §H1: revoking from `anon` and `authenticated` leaves
-- PUBLIC holding EXECUTE, `information_schema.role_routine_grants` cannot show
-- it, and the catalog reports a clean pass against a world-callable function.
revoke all on function public.is_active_verse_member(bigint, bigint) from public;
revoke all on function public.has_active_subaccount_for_versetype(bigint, text) from public;
revoke all on function public.shares_active_user_created_verse(bigint, bigint, text) from public;
revoke all on function public.is_active_chat_room_member(bigint, bigint) from public;
revoke all on function public.owns_verse_of_chat_room(bigint, bigint) from public;

grant execute on function public.is_active_verse_member(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.has_active_subaccount_for_versetype(bigint, text) to anon, authenticated, service_role;
grant execute on function public.shares_active_user_created_verse(bigint, bigint, text) to anon, authenticated, service_role;
grant execute on function public.is_active_chat_room_member(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.owns_verse_of_chat_room(bigint, bigint) to anon, authenticated, service_role;

commit;
