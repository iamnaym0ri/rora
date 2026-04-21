-- Migration 037: RLS for verse_chat_memberships
ALTER TABLE verse_chat_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "member_select" ON verse_chat_memberships;
CREATE POLICY "member_select" ON verse_chat_memberships
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_chat_memberships.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
