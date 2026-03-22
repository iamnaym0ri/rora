-- Fix 14: Add composite indexes for highest-traffic unindexed query patterns
-- Fix 15: Add unique constraint to prevent duplicate likes
-- Run via Supabase SQL editor or migration tool

-- 1. Inbox events — most queried by user + status + time
CREATE INDEX IF NOT EXISTS idx_inbox_events_user_status_created
  ON inbox_events (user_id, status, created_at DESC);

-- 2. Inbox events — idempotency key lookup
CREATE INDEX IF NOT EXISTS idx_inbox_events_idempotency
  ON inbox_events (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 3. Friends — user_id lookup
CREATE INDEX IF NOT EXISTS idx_friends_user_id
  ON friends (user_id);

-- 4. Post likes — post + user lookup
CREATE INDEX IF NOT EXISTS idx_rora_post_likes_post_user
  ON rora_post_likes (post_id, user_id);

-- 5. DM messages — thread + time
CREATE INDEX IF NOT EXISTS idx_dm_messages_thread_created
  ON dm_messages (thread_id, created_at DESC);

-- Secondary batch
-- 6. Verse feed events
CREATE INDEX IF NOT EXISTS idx_verse_feed_events_sub_verse
  ON verse_feed_events (subaccount_id, verse_type);

-- 7. Comments by post
CREATE INDEX IF NOT EXISTS idx_rora_comments_post_created
  ON rora_comments (post_id, created_at DESC);

-- 8. Verse chat messages
CREATE INDEX IF NOT EXISTS idx_verse_chat_messages_verse_channel_created
  ON verse_chat_messages (verse_type, channel_key, created_at DESC);

-- 9. Verse activity events
CREATE INDEX IF NOT EXISTS idx_verse_activity_events_recipient_verse
  ON verse_activity_events (recipient_sub_acc_id, verse_type);

-- 10. Friend activity events
CREATE INDEX IF NOT EXISTS idx_friend_activity_events_friend_created
  ON friend_activity_events (friend_user_id, created_at DESC);

-- Fix 15: Prevent duplicate likes
ALTER TABLE rora_post_likes
  ADD CONSTRAINT uq_rora_post_likes_post_user
  UNIQUE (post_id, user_id);
