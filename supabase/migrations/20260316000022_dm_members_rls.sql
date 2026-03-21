-- Migration 022: RLS for dm_members
ALTER TABLE dm_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dm_members_select_own" ON dm_members;
DROP POLICY IF EXISTS "dm_members_select_thread_member" ON dm_members;
CREATE POLICY "dm_members_select_thread_member" ON dm_members
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM dm_members dm
    JOIN verse_sub_accounts sa ON sa.id = dm.subaccount_id
    WHERE dm.thread_id = dm_members.thread_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
