-- Migration 025: RLS for verse_search_history
ALTER TABLE verse_search_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_select" ON verse_search_history;
CREATE POLICY "owner_select" ON verse_search_history
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_search_history.sub_acc_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "owner_insert" ON verse_search_history;
CREATE POLICY "owner_insert" ON verse_search_history
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_search_history.sub_acc_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);

DROP POLICY IF EXISTS "owner_delete" ON verse_search_history;
CREATE POLICY "owner_delete" ON verse_search_history
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM verse_sub_accounts sa
    WHERE sa.id = verse_search_history.sub_acc_id
      AND sa.user_id = get_app_user_id()
      AND sa.deactivated_at IS NULL
  )
);
