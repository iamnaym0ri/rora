-- Migration 021: RLS for dm_threads
ALTER TABLE dm_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dm_threads_select_member" ON dm_threads;
CREATE POLICY "dm_threads_select_member" ON dm_threads
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM dm_members dm
    JOIN verse_sub_accounts sa ON sa.id = dm.subaccount_id
    WHERE dm.thread_id = dm_threads.id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
