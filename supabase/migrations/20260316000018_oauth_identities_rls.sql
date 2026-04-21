-- Migration 018: RLS for oauth_identities
ALTER TABLE oauth_identities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_select" ON oauth_identities;
CREATE POLICY "owner_select" ON oauth_identities
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_delete" ON oauth_identities;
CREATE POLICY "owner_delete" ON oauth_identities
FOR DELETE TO authenticated
USING (user_id = get_app_user_id());
