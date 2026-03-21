-- Migration 023: RLS for main_message_threads
ALTER TABLE main_message_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "main_threads_select_participant" ON main_message_threads;
CREATE POLICY "main_threads_select_participant" ON main_message_threads
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM main_message_participants mp
    WHERE mp.thread_id = main_message_threads.id
      AND mp.user_id = get_app_user_id()
  )
);
