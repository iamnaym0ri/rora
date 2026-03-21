-- Migration 032: RLS for verse_boards
ALTER TABLE verse_boards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_or_owner_select" ON verse_boards;
CREATE POLICY "public_or_owner_select" ON verse_boards
FOR SELECT TO authenticated
USING (
  COALESCE(is_private, false) = false
  OR EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_boards.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "owner_insert" ON verse_boards;
CREATE POLICY "owner_insert" ON verse_boards
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_boards.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "owner_update" ON verse_boards;
CREATE POLICY "owner_update" ON verse_boards
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_boards.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_boards.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "owner_delete" ON verse_boards;
CREATE POLICY "owner_delete" ON verse_boards
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_boards.subaccount_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
