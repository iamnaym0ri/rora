-- Migration 003: Realtime RLS Policies
-- Enables row-level security on realtime-subscribed tables so that
-- Supabase Realtime (which connects as the anon role) only delivers
-- rows the authenticated user is allowed to see.
-- The backend uses service_role, which bypasses RLS entirely.

-- ─── 1. Helper: extract app_user_id from JWT claims ─────────────────

CREATE OR REPLACE FUNCTION get_app_user_id()
RETURNS bigint
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(
    current_setting('request.jwt.claims', true)::json->>'app_user_id',
    ''
  )::bigint;
$$;

-- ─── 2. friend_activity_events ──────────────────────────────────────

ALTER TABLE friend_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_select_own" ON friend_activity_events;
CREATE POLICY "realtime_select_own" ON friend_activity_events
  FOR SELECT
  USING (
    get_app_user_id() IS NOT NULL
    AND friend_user_id = get_app_user_id()
  );

-- ─── 3. user_verse_activity_events ──────────────────────────────────

ALTER TABLE user_verse_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_select_own" ON user_verse_activity_events;
CREATE POLICY "realtime_select_own" ON user_verse_activity_events
  FOR SELECT
  USING (
    get_app_user_id() IS NOT NULL
    AND user_id = get_app_user_id()
  );

-- ─── 4. connector_activity ──────────────────────────────────────────

ALTER TABLE connector_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_select_own" ON connector_activity;
CREATE POLICY "realtime_select_own" ON connector_activity
  FOR SELECT
  USING (
    get_app_user_id() IS NOT NULL
    AND user_id = get_app_user_id()
  );

-- ─── 5. dm_messages (verse DMs — user links through subaccounts) ────

ALTER TABLE dm_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_select_thread_member" ON dm_messages;
CREATE POLICY "realtime_select_thread_member" ON dm_messages
  FOR SELECT
  USING (
    get_app_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM dm_members m
      JOIN verse_sub_accounts sa ON sa.id = m.subaccount_id
      WHERE m.thread_id = dm_messages.thread_id
        AND sa.user_id = get_app_user_id()
    )
  );

-- ─── 6. main_messages (main-level messaging) ────────────────────────

ALTER TABLE main_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "realtime_select_thread_participant" ON main_messages;
CREATE POLICY "realtime_select_thread_participant" ON main_messages
  FOR SELECT
  USING (
    get_app_user_id() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM main_message_participants mp
      WHERE mp.thread_id = main_messages.thread_id
        AND mp.user_id = get_app_user_id()
    )
  );

-- ─── 7. Add tables to supabase_realtime publication ─────────────────

DO $$
DECLARE
  _tbl text;
BEGIN
  FOREACH _tbl IN ARRAY ARRAY[
    'friend_activity_events',
    'user_verse_activity_events',
    'connector_activity',
    'dm_messages',
    'main_messages'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND tablename = _tbl
    ) THEN
      EXECUTE format(
        'ALTER PUBLICATION supabase_realtime ADD TABLE %I', _tbl
      );
    END IF;
  END LOOP;
END;
$$;

-- ─── 8. Verification queries (run manually to confirm) ──────────────

-- Check RLS is enabled on all five tables:
--   SELECT tablename, rowsecurity
--   FROM pg_tables
--   WHERE tablename IN (
--     'friend_activity_events',
--     'user_verse_activity_events',
--     'connector_activity',
--     'dm_messages',
--     'main_messages'
--   );
--   -- All rows should show rowsecurity = true

-- Check policies exist:
--   SELECT schemaname, tablename, policyname, cmd, qual
--   FROM pg_policies
--   WHERE tablename IN (
--     'friend_activity_events',
--     'user_verse_activity_events',
--     'connector_activity',
--     'dm_messages',
--     'main_messages'
--   );

-- Check publication membership:
--   SELECT * FROM pg_publication_tables
--   WHERE pubname = 'supabase_realtime'
--     AND tablename IN (
--       'friend_activity_events',
--       'user_verse_activity_events',
--       'connector_activity',
--       'dm_messages',
--       'main_messages'
--     );

-- Simulate a request with a specific user ID (for manual testing):
--   SET request.jwt.claims = '{"app_user_id": "42"}';
--   SELECT get_app_user_id();  -- should return 42
--   SELECT * FROM friend_activity_events;  -- should only show rows for user 42
--   RESET request.jwt.claims;
