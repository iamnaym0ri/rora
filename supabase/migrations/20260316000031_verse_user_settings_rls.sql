-- Migration 031: RLS for verse_user_settings
ALTER TABLE verse_user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "allow_all_select" ON verse_user_settings;
DROP POLICY IF EXISTS "allow_all_insert" ON verse_user_settings;
DROP POLICY IF EXISTS "allow_all_update" ON verse_user_settings;
DROP POLICY IF EXISTS "allow_all_delete" ON verse_user_settings;
DROP POLICY IF EXISTS "owner_select" ON verse_user_settings;
DROP POLICY IF EXISTS "owner_insert" ON verse_user_settings;
DROP POLICY IF EXISTS "owner_update" ON verse_user_settings;

CREATE POLICY "owner_select" ON verse_user_settings
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

CREATE POLICY "owner_insert" ON verse_user_settings
FOR INSERT TO authenticated
WITH CHECK (user_id = get_app_user_id());

CREATE POLICY "owner_update" ON verse_user_settings
FOR UPDATE TO authenticated
USING (user_id = get_app_user_id())
WITH CHECK (user_id = get_app_user_id());
