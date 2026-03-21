-- Migration 012: RLS for friends
ALTER TABLE friends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "party_select" ON friends;
CREATE POLICY "party_select" ON friends FOR SELECT TO authenticated USING (user_id = get_app_user_id() OR friend_id = get_app_user_id());
DROP POLICY IF EXISTS "owner_insert" ON friends;
CREATE POLICY "owner_insert" ON friends FOR INSERT TO authenticated WITH CHECK (user_id = get_app_user_id());
DROP POLICY IF EXISTS "owner_delete" ON friends;
CREATE POLICY "owner_delete" ON friends FOR DELETE TO authenticated USING (user_id = get_app_user_id());
