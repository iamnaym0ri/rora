-- Migration 006: Write RLS policies for dm_messages
-- Extends migration 003 which added SELECT-only policy.
-- RLS is already enabled on this table.
-- dm_messages uses sender_subaccount_id → verse_sub_accounts.user_id for ownership.

-- INSERT: sender subaccount must belong to auth user AND be a thread member
DROP POLICY IF EXISTS "owner_insert" ON dm_messages;
CREATE POLICY "owner_insert" ON dm_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM verse_sub_accounts sa
      WHERE sa.id = dm_messages.sender_subaccount_id
        AND sa.user_id = get_app_user_id()
    )
    AND EXISTS (
      SELECT 1 FROM dm_members m
      WHERE m.thread_id = dm_messages.thread_id
        AND m.subaccount_id = dm_messages.sender_subaccount_id
    )
  );

-- UPDATE: only own messages (via subaccount ownership)
DROP POLICY IF EXISTS "owner_update" ON dm_messages;
CREATE POLICY "owner_update" ON dm_messages
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM verse_sub_accounts sa
      WHERE sa.id = dm_messages.sender_subaccount_id
        AND sa.user_id = get_app_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM verse_sub_accounts sa
      WHERE sa.id = dm_messages.sender_subaccount_id
        AND sa.user_id = get_app_user_id()
    )
  );

-- DELETE: only own messages (via subaccount ownership)
DROP POLICY IF EXISTS "owner_delete" ON dm_messages;
CREATE POLICY "owner_delete" ON dm_messages
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM verse_sub_accounts sa
      WHERE sa.id = dm_messages.sender_subaccount_id
        AND sa.user_id = get_app_user_id()
    )
  );
