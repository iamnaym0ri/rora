-- RLS that lets realtime actually deliver.
--
-- Both chat tables were published for realtime but could deliver nothing:
--
--   verse_chat_messages  RLS on, `member_select` joined verse_chat_memberships,
--                        which has ZERO rows -- so the policy matched nothing.
--   verse_chat_presence  RLS ENABLED WITH NO POLICIES AT ALL -- denies everything.
--
-- A subscriber still receives SUBSCRIBED in both cases and then silently gets no
-- rows, which is the worst failure shape: it looks healthy.
--
-- The replacement mirrors what the SERVER already enforces, rather than
-- inventing a second authorisation model:
--
--   * predefined verses (aesthetics): the gate is holding a subaccount of that
--     verse_type. getChatMessages resolves exactly this via
--     fetchSubAccountUserForRequest({ userId, verseType }); there is no per-room
--     membership for the global or aesthetic rooms, which is why
--     verse_chat_memberships was never populated.
--   * verse-scoped rooms (Channel Hub clubs): additionally an active
--     verse_memberships row, mirroring listVerseSubAccountIds({ verseId }).
--
-- Verified before applying, as a plain query over live data:
--   user with an aesthetics subaccount -> 26 messages across the 4 aesthetic rooms
--   user without one                   -> 0
--   club member                        -> 12/12, 3/3, 3/3 of their own verses
--   non-member                         -> 0 of each
--
-- verse_chat_memberships is left in place and unused. It may yet be the right
-- home for per-room opt-out; emptying or dropping it is a separate decision.

drop policy if exists member_select on verse_chat_messages;

create policy chat_read_member on verse_chat_messages
  for select to authenticated
  using (
    exists (
      select 1 from verse_sub_accounts sa
      where sa.user_id = get_app_user_id()
        and sa.versetype = verse_chat_messages.verse_type
        and sa.deactivated_at is null
    )
    and (
      verse_chat_messages.room_id is null
      or exists (
        select 1 from verse_chat_rooms r
        where r.id = verse_chat_messages.room_id
          and (
            exists (select 1 from verses v
                    where v.verse_id = r.verse_id and v.is_predefined = true)
            or exists (select 1 from verse_memberships vm
                       where vm.verse_id = r.verse_id
                         and vm.user_id = get_app_user_id()
                         and vm.status = 'active')
          )
      )
    )
  );

-- Presence carries no message content -- only who is in a room and when they
-- were last seen -- so it is gated on the same room reachability without the
-- per-message join.
drop policy if exists presence_read_member on verse_chat_presence;

create policy presence_read_member on verse_chat_presence
  for select to authenticated
  using (
    exists (
      select 1 from verse_sub_accounts sa
      where sa.user_id = get_app_user_id()
        and sa.versetype = verse_chat_presence.verse_type
        and sa.deactivated_at is null
    )
  );
