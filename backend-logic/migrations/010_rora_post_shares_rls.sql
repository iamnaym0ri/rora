-- Migration 010: RLS for rora_post_shares
ALTER TABLE rora_post_shares ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "authenticated_select" ON rora_post_shares;
CREATE POLICY "authenticated_select" ON rora_post_shares FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "owner_insert" ON rora_post_shares;
CREATE POLICY "owner_insert" ON rora_post_shares FOR INSERT TO authenticated WITH CHECK (user_id = get_app_user_id());
DROP POLICY IF EXISTS "owner_delete" ON rora_post_shares;
CREATE POLICY "owner_delete" ON rora_post_shares FOR DELETE TO authenticated USING (user_id = get_app_user_id());
