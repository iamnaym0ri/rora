-- Migration 015: RLS for verse_feed_user_profiles
ALTER TABLE verse_feed_user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own_select" ON verse_feed_user_profiles;
CREATE POLICY "own_select" ON verse_feed_user_profiles FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_feed_user_profiles.subaccount_id AND sa.user_id = get_app_user_id()));
DROP POLICY IF EXISTS "owner_insert" ON verse_feed_user_profiles;
CREATE POLICY "owner_insert" ON verse_feed_user_profiles FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_feed_user_profiles.subaccount_id AND sa.user_id = get_app_user_id()));
DROP POLICY IF EXISTS "owner_update" ON verse_feed_user_profiles;
CREATE POLICY "owner_update" ON verse_feed_user_profiles FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_feed_user_profiles.subaccount_id AND sa.user_id = get_app_user_id())) WITH CHECK (EXISTS (SELECT 1 FROM verse_sub_accounts sa WHERE sa.id = verse_feed_user_profiles.subaccount_id AND sa.user_id = get_app_user_id()));
