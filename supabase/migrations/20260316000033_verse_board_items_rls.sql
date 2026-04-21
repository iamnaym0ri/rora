-- Migration 033: RLS for verse_board_items
ALTER TABLE verse_board_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "board_visible_select" ON verse_board_items;
CREATE POLICY "board_visible_select" ON verse_board_items
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_boards b
    WHERE b.id = verse_board_items.board_id
      AND (
        COALESCE(b.is_private, false) = false
        OR EXISTS (
          SELECT 1
          FROM verse_sub_accounts sa
          WHERE sa.id = b.subaccount_id
            AND sa.user_id = get_app_user_id()
            AND sa.deactivated_at IS NULL
        )
      )
  )
);

DROP POLICY IF EXISTS "board_owner_insert" ON verse_board_items;
CREATE POLICY "board_owner_insert" ON verse_board_items
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM verse_boards b
    JOIN verse_sub_accounts sa ON sa.id = b.subaccount_id
    WHERE b.id = verse_board_items.board_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "board_owner_delete" ON verse_board_items;
CREATE POLICY "board_owner_delete" ON verse_board_items
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_boards b
    JOIN verse_sub_accounts sa ON sa.id = b.subaccount_id
    WHERE b.id = verse_board_items.board_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
