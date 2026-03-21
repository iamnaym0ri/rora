-- Migration 011: RLS for rora_post_views
ALTER TABLE rora_post_views ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own_select" ON rora_post_views;
CREATE POLICY "own_select" ON rora_post_views FOR SELECT TO authenticated USING (user_id = get_app_user_id());
DROP POLICY IF EXISTS "owner_insert" ON rora_post_views;
CREATE POLICY "owner_insert" ON rora_post_views FOR INSERT TO authenticated WITH CHECK (user_id = get_app_user_id());
