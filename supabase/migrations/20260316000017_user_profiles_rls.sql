-- Migration 017: RLS for user_profiles
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_select" ON user_profiles;
CREATE POLICY "authenticated_select" ON user_profiles
FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "owner_update" ON user_profiles;
CREATE POLICY "owner_update" ON user_profiles
FOR UPDATE TO authenticated
USING (user_id = get_app_user_id())
WITH CHECK (user_id = get_app_user_id());
