-- Publish verse_chat_messages for realtime.
--
-- chatBlock polls every 2.5s per viewer per open thread, for BOTH Verse rooms
-- (kind="room") and Verse DMs (kind="dm"), whether or not anything was said.
-- Latency is not the problem — this table holds 48 rows — but the poll cost is
-- paid per viewer regardless of traffic, so it is the number that scales badly.
--
-- Safe to publish because RLS is enabled with a `member_select` policy and
-- Supabase realtime enforces RLS on delivery: a subscriber receives only rows it
-- could already SELECT. Without that policy this would broadcast every room to
-- every subscriber.
--
-- PUBLISH BEFORE SHIPPING THE CLIENT. Subscribing to an unpublished table
-- reports SUBSCRIBED and then delivers nothing, and because the client slows its
-- poll once realtime is live, chat would get SLOWER than it is today. That
-- exact trap was caught in the verse_chat_presence change.
alter publication supabase_realtime add table verse_chat_messages;

-- DELETE and UPDATE payloads carry only the primary key under the default
-- replica identity. The client needs channel_key on every event to decide
-- whether a change belongs to the thread being viewed, and a deleted row's
-- channel_key is not in the payload without this.
alter table verse_chat_messages replica identity full;
