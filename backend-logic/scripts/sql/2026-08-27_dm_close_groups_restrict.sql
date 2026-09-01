-- Rora Main messaging realignment: per-side DM closure, group governance, and
-- "restrict" as a second, softer relation next to a block.
--
-- Three independent facts had nowhere to live:
--
--   1. CLOSING A DM IS ONE-SIDED. Leaving a conversation was all-or-nothing —
--      a participant row exists or it does not — so there was no way to say
--      "take this out of MY rail" without also taking it out of the other
--      person's. `closed_at` is that per-seat state. The thread and its
--      history stay intact; only the closer's rail hides it. The other side
--      never learns. When every seat is closed the thread is genuinely dead
--      to both and the service hard-deletes it (rows + bucket objects) —
--      that erasure is done in the service, not here, because it has to
--      remove Supabase storage objects too.
--
--   2. A GROUP HAS A HIERARCHY. `main_message_participants` was a flat
--      membership set, so "who may invite", "who may rename", and "who
--      inherits the group if the owner walks" had no answer. `role` gives the
--      three-tier vocabulary the group overlays are built on. Default
--      'member' is correct for every existing row: DMs ignore the column
--      entirely, and pre-existing groups get an owner backfilled below from
--      the earliest joiner.
--
--   3. RESTRICT IS NOT A BLOCK. A block severs the relationship in both
--      directions and is visible by its effects. A restrict is silent: the
--      restricted person keeps every capability they had, but their traffic
--      stops ringing the restrictor's bell. Both are "a directed relation
--      from me to you", so they share `user_blocks` rather than forking a
--      near-identical table — but every existing block-check reader MUST
--      filter `kind = 'block'` or a restrict would silently sever a DM.
--
-- Plus one inbox event type: a member who inherits a group needs to be told,
-- because ownership can land on them while they are not looking.

begin;

-- ── 1. Per-seat DM closure ──────────────────────────────────────────
alter table public.main_message_participants
  add column if not exists closed_at timestamptz null;

comment on column public.main_message_participants.closed_at is
  'When this participant closed the thread from their own rail. Null = open. '
  'Cleared by any inbound message (the thread reopens with full history) and '
  'by the owner explicitly reopening from the counterpart profile.';

-- The thread list reads "my open seats", so the filter belongs on the index.
create index if not exists main_message_participants_open_seats_idx
  on public.main_message_participants (user_id)
  where closed_at is null;

-- ── 2. Group roles ──────────────────────────────────────────────────
alter table public.main_message_participants
  add column if not exists role text not null default 'member';

alter table public.main_message_participants
  drop constraint if exists main_message_participants_role_check;
alter table public.main_message_participants
  add constraint main_message_participants_role_check
  check (role in ('owner', 'admin', 'member'));

comment on column public.main_message_participants.role is
  'Group governance tier. Meaningless for kind=''dm'' threads. Exactly one '
  '''owner'' per group is an invariant the service holds, not the DB — a '
  'partial unique index would make ownership TRANSFER a two-statement race.';

-- Backfill an owner for every pre-existing group: the earliest joiner. Without
-- this, an old group has no owner at all and its manage overlay would offer
-- nobody the edit/invite/promote controls.
with first_seat as (
  select distinct on (p.thread_id) p.thread_id, p.user_id
  from public.main_message_participants p
  join public.main_message_threads t on t.id = p.thread_id
  where t.kind = 'group'
  order by p.thread_id, p.joined_at asc, p.user_id asc
)
update public.main_message_participants p
   set role = 'owner'
  from first_seat f
 where p.thread_id = f.thread_id
   and p.user_id = f.user_id
   and not exists (
     select 1 from public.main_message_participants o
      where o.thread_id = p.thread_id and o.role = 'owner'
   );

-- ── 3. Restrict, alongside block ────────────────────────────────────
alter table public.user_blocks
  add column if not exists kind text not null default 'block';

alter table public.user_blocks
  drop constraint if exists user_blocks_kind_check;
alter table public.user_blocks
  add constraint user_blocks_kind_check
  check (kind in ('block', 'restrict'));

comment on column public.user_blocks.kind is
  '''block'' severs the relationship both ways and is enforced at every send. '
  '''restrict'' is silent: delivery is unchanged, but the row suppresses the '
  'unread signal, the badge and the presence read for the restrictor. The '
  'UNIQUE (user_id, blocked_user_id) means a pair holds ONE relation — '
  'blocking someone you had restricted upgrades the same row.';

-- ── 4. Inbox: inherited group ownership ─────────────────────────────
alter table public.inbox_events drop constraint if exists inbox_events_valid_event_type;
alter table public.inbox_events add constraint inbox_events_valid_event_type check (
  event_type = any (array[
    'friend_request_received', 'friend_request_accepted', 'friend_request_rejected', 'friend_removed',
    'post_liked', 'tweet_liked', 'post_commented', 'tweet_replied',
    'mention', 'content_shared', 'platform_notice', 'moderation_notice',
    'verse_post_liked', 'verse_post_commented', 'verse_post_reply',
    'verse_invite_received', 'verse_invite_accepted', 'verse_member_joined',
    'verse_join_requested', 'verse_join_declined',
    'verse_archived', 'verse_restored', 'verse_removed',
    'group_ownership_transferred'
  ])
);

commit;
