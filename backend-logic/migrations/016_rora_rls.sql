-- Migration 016: RLS for rora
ALTER TABLE rora ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "self_select" ON rora;
CREATE POLICY "self_select" ON rora
FOR SELECT TO authenticated
USING (id = get_app_user_id());

DROP POLICY IF EXISTS "self_update" ON rora;
CREATE POLICY "self_update" ON rora
FOR UPDATE TO authenticated
USING (id = get_app_user_id())
WITH CHECK (id = get_app_user_id());
