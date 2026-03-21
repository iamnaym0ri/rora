-- Migration 013: RLS for verse_sub_accounts
ALTER TABLE verse_sub_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select" ON verse_sub_accounts;
CREATE POLICY "authenticated_select" ON verse_sub_accounts FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "owner_insert" ON verse_sub_accounts;
CREATE POLICY "owner_insert" ON verse_sub_accounts FOR INSERT TO authenticated WITH CHECK (user_id = get_app_user_id());
DROP POLICY IF EXISTS "owner_update" ON verse_sub_accounts;
CREATE POLICY "owner_update" ON verse_sub_accounts FOR UPDATE TO authenticated USING (user_id = get_app_user_id()) WITH CHECK (user_id = get_app_user_id());
