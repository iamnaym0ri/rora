-- `verse.access.manage` is no longer owner-exclusive: a mod, and any custom
-- role an owner grants it to, may now create, list and revoke this Verse's
-- invites. The Express layer enforces that through `resolveInviteAuthority`.
--
-- WHY THIS FILE EXISTS. `verse_invites` carries owner-only RLS keyed on
-- `verses.owner_user_id`. The backend holds the service-role key and bypasses
-- RLS entirely, so nothing is BROKEN by leaving it — but leaving it recreates
-- the exact defect the Phase 1 authority work exists to remove: two authorities
-- answering the same question differently, with only one of them enforced. The
-- next person to reach these rows over PostgREST would find a rule that
-- contradicts the product.
--
-- The predicate mirrors the service: canonical owner, OR an active membership
-- whose role is one the platform recognises as holding invite management.
-- Custom roles are deliberately NOT resolved here — a bundle lives in
-- `verses.governance.roles` as jsonb and evaluating it in a row policy would
-- put the capability model in two languages. The floor is intentionally
-- narrower than the service; it is a backstop, not the authority.

begin;

drop policy if exists verse_owner_select_invites on public.verse_invites;
create policy verse_owner_select_invites on public.verse_invites
  for select using (
    exists (
      select 1 from public.verses v
       where v.verse_id = verse_invites.verse_id
         and v.owner_user_id = get_app_user_id()
    )
    or exists (
      select 1 from public.verse_memberships m
       where m.verse_id = verse_invites.verse_id
         and m.user_id = get_app_user_id()
         and m.status = 'active'
         and m.role in ('owner', 'mod', 'moderator')
    )
  );

drop policy if exists verse_owner_delete_invites on public.verse_invites;
create policy verse_owner_delete_invites on public.verse_invites
  for delete using (
    exists (
      select 1 from public.verses v
       where v.verse_id = verse_invites.verse_id
         and v.owner_user_id = get_app_user_id()
    )
    or exists (
      select 1 from public.verse_memberships m
       where m.verse_id = verse_invites.verse_id
         and m.user_id = get_app_user_id()
         and m.status = 'active'
         and m.role in ('owner', 'mod', 'moderator')
    )
  );

-- INSERT and UPDATE are left owner-only on purpose. Revocation is a soft
-- delete written by the service as an UPDATE of `revoked_at`, and widening
-- UPDATE here would let a direct writer rewrite a token or an expiry rather
-- than just revoke — a strictly larger power than the capability names.

commit;
