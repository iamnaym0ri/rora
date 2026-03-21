-- Migration 024: RLS for main_message_participants
ALTER TABLE main_message_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "main_participants_select_own" ON main_message_participants;
DROP POLICY IF EXISTS "main_participants_select_thread_member" ON main_message_participants;
CREATE POLICY "main_participants_select_thread_member" ON main_message_participants
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM main_message_participants mp
    WHERE mp.thread_id = main_message_participants.thread_id
      AND mp.user_id = get_app_user_id()
  )
);
