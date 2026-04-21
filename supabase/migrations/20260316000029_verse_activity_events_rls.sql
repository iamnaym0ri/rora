-- Migration 029: RLS for verse_activity_events
ALTER TABLE verse_activity_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "recipient_select" ON verse_activity_events;
CREATE POLICY "recipient_select" ON verse_activity_events
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_activity_events.recipient_sub_acc_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "actor_insert" ON verse_activity_events;
CREATE POLICY "actor_insert" ON verse_activity_events
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_activity_events.actor_sub_acc_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
