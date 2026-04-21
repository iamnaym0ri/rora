-- Migration 026: RLS for rora_main_settings
ALTER TABLE rora_main_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_select" ON rora_main_settings;
CREATE POLICY "owner_select" ON rora_main_settings
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_insert" ON rora_main_settings;
CREATE POLICY "owner_insert" ON rora_main_settings
FOR INSERT TO authenticated
WITH CHECK (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_update" ON rora_main_settings;
CREATE POLICY "owner_update" ON rora_main_settings
FOR UPDATE TO authenticated
USING (user_id = get_app_user_id())
WITH CHECK (user_id = get_app_user_id());
