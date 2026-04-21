-- Migration 035: RLS for call_sessions
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "participant_select" ON call_sessions;
CREATE POLICY "participant_select" ON call_sessions
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM call_participants cp
    WHERE cp.session_id = call_sessions.id
      AND (
        cp.user_id = get_app_user_id()
        OR EXISTS (
          SELECT 1
          FROM verse_sub_accounts sa
          WHERE sa.id = cp.subaccount_id
            AND sa.user_id = get_app_user_id()
            AND sa.deactivated_at IS NULL
        )
      )
  )
);
