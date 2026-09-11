-- Inbox vocabulary — the Verse lifecycle events.
--
-- WHAT WAS MISSING. A member had NO signal when a Verse they belonged to was
-- archived or removed. `verseArch/lifecycle/verseLifecycleService.js` emitted
-- nothing at all — archive, restore and discard all changed `verses.status`
-- and told nobody — so a Verse could disappear from under people silently.
--
-- WHY THIS FILE EXISTS AT ALL. `inbox_events.event_type` is CHECK-constrained,
-- and this exact constraint has already silently killed new event types once:
-- the 2026-08-25 realignment found `verse_invite_received`, `moderation_notice`
-- and `content_shared` being rejected with 23514 into a fire-and-forget
-- `.catch()`, so the inserts failed and nothing surfaced. Adding a type to the
-- vocabulary WITHOUT adding it here reproduces that failure exactly.
--
-- `tests/inboxEventVocabulary.contract.mjs` asserts this list matches
-- INBOX_EVENT_TYPES exactly, which is what caught the omission this time.

ALTER TABLE public.inbox_events
  DROP CONSTRAINT IF EXISTS inbox_events_valid_event_type;

ALTER TABLE public.inbox_events
  ADD CONSTRAINT inbox_events_valid_event_type CHECK (event_type = ANY (ARRAY[
    'friend_request_received'::text,
    'friend_request_accepted'::text,
    'friend_request_rejected'::text,
    'friend_removed'::text,
    'post_liked'::text,
    'tweet_liked'::text,
    'post_commented'::text,
    'tweet_replied'::text,
    'mention'::text,
    'content_shared'::text,
    'platform_notice'::text,
    'moderation_notice'::text,
    'verse_post_liked'::text,
    'verse_post_commented'::text,
    'verse_post_reply'::text,
    'verse_invite_received'::text,
    'verse_invite_accepted'::text,
    'verse_member_joined'::text,
    'verse_join_requested'::text,
    'verse_join_declined'::text,
    -- NEW 2026-08-26 — the Verse's own lifecycle.
    'verse_archived'::text,
    'verse_restored'::text,
    'verse_removed'::text
  ]));

-- Verify:
--   SELECT pg_get_constraintdef(oid) FROM pg_constraint
--    WHERE conname = 'inbox_events_valid_event_type';
--   -- expect all 23 types, including the three verse_* lifecycle ones
