-- Migration 030: RLS for user_presence
ALTER TABLE user_presence ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select" ON user_presence;
CREATE POLICY "authenticated_select" ON user_presence
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "owner_insert" ON user_presence;
CREATE POLICY "owner_insert" ON user_presence
FOR INSERT TO authenticated
WITH CHECK (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_update" ON user_presence;
CREATE POLICY "owner_update" ON user_presence
FOR UPDATE TO authenticated
USING (user_id = get_app_user_id())
WITH CHECK (user_id = get_app_user_id());
