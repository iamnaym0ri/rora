-- Migration 036: RLS for call_participants
ALTER TABLE call_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_select" ON call_participants;
CREATE POLICY "own_select" ON call_participants
FOR SELECT TO authenticated
USING (
  user_id = get_app_user_id()
  OR EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = call_participants.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
