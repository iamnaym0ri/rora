-- Migration 034: RLS for saved_content
ALTER TABLE saved_content ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_select" ON saved_content;
CREATE POLICY "owner_select" ON saved_content
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_insert" ON saved_content;
CREATE POLICY "owner_insert" ON saved_content
FOR INSERT TO authenticated
WITH CHECK (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_delete" ON saved_content;
CREATE POLICY "owner_delete" ON saved_content
FOR DELETE TO authenticated
USING (user_id = get_app_user_id());
