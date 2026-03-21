-- Migration 027: RLS for user_connectors
ALTER TABLE user_connectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "uc_owner_select" ON user_connectors;
CREATE POLICY "uc_owner_select" ON user_connectors
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "uc_owner_delete" ON user_connectors;
CREATE POLICY "uc_owner_delete" ON user_connectors
FOR DELETE TO authenticated
USING (user_id = get_app_user_id());
