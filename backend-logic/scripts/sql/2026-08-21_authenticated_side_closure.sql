-- =====================================================================
-- Recursive Security Closure — the authenticated-side repair
-- =====================================================================
--
-- The 2026-08-21 hardening pass closed the public schema against `anon` and
-- said plainly what it had NOT closed: "It is not yet true for `authenticated`."
-- This is that clause.
--
-- EVERY PREDICATE BELOW WAS CHECKED AGAINST THE LIVE DISTRIBUTION OF THE COLUMN
-- IT KEYS ON, because the defect being repaired here is precisely a policy that
-- referenced the right column and compared it against a value no row carried
-- (`verse_chat_channels.read_policy <> 'owner'`, with zero 'owner' rows).
--
--   rora_posts.visibility        public 2928 · private 14        both occur
--   verse_chat_channels.read_policy  members 123 · mod 2 · owner 0
--   verse_memberships.role       owner 56 · member 41 · mod 0    <- NO 'mod'
--   user_profiles.privacy_settings->>'online_status_visibility'  friends 40/40
--   user_profiles.privacy_settings->>'banner_visibility'         public  40/40
--
-- THE ROLE CENSUS IS WHY THERE IS NO `mod` BRANCH ANYWHERE BELOW. The F3 recon
-- suggested one; writing it would have created a second policy comparing
-- against a literal that occurs zero times — the same defect, newly authored.
-- `read_policy IN ('members','mod')` is a CHANNEL attribute and does occur;
-- `verse_memberships.role = 'mod'` is a MEMBER attribute and does not.
--
-- CONSUMER POSITION, measured rather than assumed. `rora-frontend` holds one
-- Supabase client. It never issues a PostgREST read: its three consumers open
-- realtime channels only, bound to `friend_activity_events`,
-- `connector_activity`, `user_verse_activity_events`, `main_messages` and
-- `dm_messages`, plus two broadcast channels. NONE of the tables touched below
-- is in `supabase_realtime`, and no browser names any of them. Every backend
-- consumer connects as `service_role` (BYPASSRLS) through `shared/db.js`, or as
-- `postgres` through `DATABASE_URL`. So none of these changes can drop a live
-- subscription or break a product read.
--
-- Idempotent. Safe to re-run.

begin;

-- ── 1. verse_invites — an authorization bypass, not a disclosure ───────────
--
-- `authenticated_read_invite_by_token` was `USING (true)`. The name promises a
-- token predicate its body never contained, so any signed-in account could
-- enumerate every invite token in the platform and join any invite-only Verse.
-- 39 of 64 Verses are invite-only.
--
-- The three sibling policies are already correct and are left exactly as they
-- are: the Verse owner selects, inserts, updates and deletes its own invites.
-- Redemption is a backend path on `service_role`, which never consulted this
-- policy — so dropping it removes the bypass and nothing else.
drop policy if exists authenticated_read_invite_by_token on public.verse_invites;

-- ── 2. verse_chat_channels — L21 ──────────────────────────────────────────
--
-- `read_policy <> 'owner'` is TRUE for all 125 rows because no row carries
-- 'owner'. The column that says "members only" is the one the leak keyed on.
-- 118 of the 125 exposed channels sit in Verses that are not public.
--
-- `is_active_verse_member()` and NOT an inline sub-select on
-- `verse_memberships`: the inline shape is what deadlocked `verse_chat_rooms`
-- and `verse_chat_room_members` at 42P17. A SECURITY DEFINER helper does not
-- re-enter RLS.
drop policy if exists verse_chat_channels_select_member on public.verse_chat_channels;
create policy verse_chat_channels_select_member on public.verse_chat_channels
  for select
  using (
    exists (select 1 from public.verses v
             where v.verse_id = verse_chat_channels.verse_id
               and v.owner_user_id = public.get_app_user_id())
    or (read_policy in ('members', 'mod')
        and public.is_active_verse_member(verse_chat_channels.verse_id, public.get_app_user_id()))
  );

-- ── 3. rora_posts — enforce the column the product already stores ──────────
--
-- `visibility` was stored and never enforced: all 2942 posts were readable by
-- any signed-in account, including the 14 marked private. Both literals occur
-- in the data, so this predicate is decidable for every row.
drop policy if exists authenticated_select on public.rora_posts;
create policy authenticated_select on public.rora_posts
  for select to authenticated
  using (visibility = 'public' or user_id = public.get_app_user_id());

-- ── 4–6. rora_comments / rora_post_likes / rora_post_shares ────────────────
--
-- Each was `USING (true)`. Each hangs off a post, so the correct rule is "your
-- own row, or a row on a post you can see".
--
-- THE SUB-SELECT IS DELIBERATELY BARE. A table referenced inside a policy body
-- is itself RLS-filtered — that is exactly the mechanism that produces 42P17
-- when two policies reference each other. Here the reference is one-way
-- (`rora_posts` names none of these three), so `EXISTS (SELECT 1 FROM
-- rora_posts p WHERE p.id = post_id)` means "a post I am allowed to see" and
-- stays correct automatically if §3's post rule ever changes. Restating the
-- visibility test here would put the same rule in four places to rot.
drop policy if exists authenticated_select on public.rora_comments;
create policy authenticated_select on public.rora_comments
  for select to authenticated
  using (
    user_id = public.get_app_user_id()
    or exists (select 1 from public.rora_posts p where p.id = rora_comments.post_id)
  );

drop policy if exists authenticated_select on public.rora_post_likes;
create policy authenticated_select on public.rora_post_likes
  for select to authenticated
  using (
    user_id = public.get_app_user_id()
    or exists (select 1 from public.rora_posts p where p.id = rora_post_likes.post_id)
  );

drop policy if exists authenticated_select on public.rora_post_shares;
create policy authenticated_select on public.rora_post_shares
  for select to authenticated
  using (
    user_id = public.get_app_user_id()
    or exists (select 1 from public.rora_posts p where p.id = rora_post_shares.post_id)
  );

-- ── 7. user_presence — the product had already decided, and RLS ignored it ─
--
-- This is NOT the open product question "should presence be public". Every one
-- of the 40 profiles carries `online_status_visibility = 'friends'`; not one
-- says public. The preference is stored, the UI offers it, and the policy said
-- `USING (true)`. Honouring it is enforcement, not a new decision.
--
-- `friends` is safe to reference: its own policies name only `get_app_user_id()`
-- and never come back to `user_presence`, so there is no cycle. The friendship
-- is checked in both directions because the table stores a direction.
drop policy if exists authenticated_select on public.user_presence;
create policy authenticated_select on public.user_presence
  for select to authenticated
  using (
    user_id = public.get_app_user_id()
    or exists (
      select 1 from public.friends f
       where (f.user_id = public.get_app_user_id() and f.friend_id = user_presence.user_id)
          or (f.friend_id = public.get_app_user_id() and f.user_id = user_presence.user_id)
    )
  );

-- ── 8. verse_chat_presence — closed, and the reason is a missing column ────
--
-- 82 rows readable by any signed-in account. The right rule is "an active
-- member of the Verse this presence belongs to", and the table CANNOT EXPRESS
-- IT: its columns are `verse_type, channel_key, subaccount_id, last_seen_at`
-- and there is no verse_id. `verse_type` is the self-verse coordinate that is
-- known to be ambiguous — a self-verse carries two mismatched verse types and
-- resolving a subaccount by it is a recorded defect.
--
-- So the policy is removed rather than rewritten wrongly. The table keeps RLS
-- with the remaining write policies; `service_role` is unaffected and every
-- consumer is `service_role`. Adding `verse_id` and a member predicate is
-- reported as a design task, not guessed at here.
drop policy if exists authenticated_select_chat_presence on public.verse_chat_presence;

-- ── 9. user_profiles — the leak is a COLUMN, so the fix is a column ────────
--
-- The rows themselves are public by the product's own stored preference:
-- `banner_visibility` and `background_visibility` are 'public' for all 40
-- profiles, and pfp/banner/bio/background render on every profile page. Making
-- the rows self-only would break profiles to fix nothing.
--
-- `privacy_settings` is the part that is not public — it is each user's private
-- configuration, and it was readable by every signed-in account. RLS cannot
-- filter a column, so this is a column-level grant.
--
-- IT IS WRITTEN IN TWO STEPS FOR A MEASURED REASON. A bare
-- `REVOKE SELECT (privacy_settings) ... FROM authenticated` IS A COMPLETE
-- NO-OP while the role still holds the table-wide SELECT: measured here on
-- 2026-08-21, `has_column_privilege` still returned true afterwards and the
-- column still read. A privilege is the SUM of what is held, so a column
-- revoke cannot subtract from a table grant. The table grant has to go first
-- and the permitted columns be granted back explicitly. This is hardening
-- §H1's lesson in a third place: the revoke that reads as correct, and the
-- catalog that agrees with it, while the door stays open.
revoke select on public.user_profiles from anon, authenticated;
grant select (id, user_id, profile_picture, banner_picture, bio, background_image)
  on public.user_profiles to anon, authenticated;

-- ── 10. verse_chat_rooms ↔ verse_chat_room_members — L20's 42P17 ───────────
--
-- Each policy sub-selects the other's table, so each re-enters the other's RLS
-- and both return `42P17 infinite recursion` to every non-BYPASSRLS role. It
-- fails CLOSED, so it was never a leak — but neither policy has ever worked.
--
-- Two SECURITY DEFINER helpers break the cycle the same way `verse_memberships`
-- already does. They are `STABLE`, pinned to an explicit `search_path`, and
-- take the acting user as a parameter exactly like `is_active_verse_member` —
-- the pattern the four retained RLS helpers already establish.
create or replace function public.is_active_chat_room_member(p_room_id bigint, p_user_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select exists (
    select 1 from public.verse_chat_room_members m
     where m.room_id = p_room_id and m.user_id = p_user_id and m.status = 'active'
  );
$fn$;

create or replace function public.owns_verse_of_chat_room(p_room_id bigint, p_user_id bigint)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $fn$
  select exists (
    select 1 from public.verse_chat_rooms r
      join public.verses v on v.verse_id = r.verse_id
     where r.id = p_room_id and v.owner_user_id = p_user_id
  );
$fn$;

-- These two are the RLS model, like the four the hardening pass retained: they
-- are invoked from policy bodies as the querying role, so the querying role
-- must be able to execute them. PUBLIC's default EXECUTE is revoked and the
-- grants are made EXPLICIT — hardening §H1's lesson, where a revoke from named
-- roles left PUBLIC holding EXECUTE and the catalog could not show it.
revoke all on function public.is_active_chat_room_member(bigint, bigint) from public;
revoke all on function public.owns_verse_of_chat_room(bigint, bigint) from public;
grant execute on function public.is_active_chat_room_member(bigint, bigint) to anon, authenticated, service_role;
grant execute on function public.owns_verse_of_chat_room(bigint, bigint) to anon, authenticated, service_role;

drop policy if exists verse_room_members_read_private on public.verse_chat_rooms;
create policy verse_room_members_read_private on public.verse_chat_rooms
  for select
  using (is_private = true
         and public.is_active_chat_room_member(verse_chat_rooms.id, public.get_app_user_id()));

drop policy if exists room_member_select on public.verse_chat_room_members;
create policy room_member_select on public.verse_chat_room_members
  for select
  using (user_id = public.get_app_user_id()
         or public.owns_verse_of_chat_room(verse_chat_room_members.room_id, public.get_app_user_id()));

drop policy if exists room_member_owner_manage on public.verse_chat_room_members;
create policy room_member_owner_manage on public.verse_chat_room_members
  for all
  using (public.owns_verse_of_chat_room(verse_chat_room_members.room_id, public.get_app_user_id()))
  with check (public.owns_verse_of_chat_room(verse_chat_room_members.room_id, public.get_app_user_id()));

commit;
