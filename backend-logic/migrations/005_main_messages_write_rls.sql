-- Migration 005: Write RLS policies for main_messages
-- Extends migration 003 which added SELECT-only policy.
-- RLS is already enabled on this table.

-- INSERT: sender must be the authenticated user and a thread participant
DROP POLICY IF EXISTS "owner_insert" ON main_messages;
CREATE POLICY "owner_insert" ON main_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = get_app_user_id()
    AND EXISTS (
      SELECT 1 FROM main_message_participants mp
      WHERE mp.thread_id = main_messages.thread_id
        AND mp.user_id = get_app_user_id()
    )
  );

-- UPDATE: only own messages
DROP POLICY IF EXISTS "owner_update" ON main_messages;
CREATE POLICY "owner_update" ON main_messages
  FOR UPDATE
  TO authenticated
  USING (sender_id = get_app_user_id())
  WITH CHECK (sender_id = get_app_user_id());

-- DELETE: only own messages
DROP POLICY IF EXISTS "owner_delete" ON main_messages;
CREATE POLICY "owner_delete" ON main_messages
  FOR DELETE
  TO authenticated
  USING (sender_id = get_app_user_id());
