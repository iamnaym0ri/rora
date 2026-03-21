-- Migration 007: RLS policies for rora_comments
-- Defense-in-depth: backend uses service_role (bypasses RLS).

ALTER TABLE rora_comments ENABLE ROW LEVEL SECURITY;

-- SELECT: comments are public content, any authenticated user can read
DROP POLICY IF EXISTS "authenticated_select" ON rora_comments;
CREATE POLICY "authenticated_select" ON rora_comments
  FOR SELECT
  TO authenticated
  USING (true);

-- INSERT: only the comment owner
DROP POLICY IF EXISTS "owner_insert" ON rora_comments;
CREATE POLICY "owner_insert" ON rora_comments
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = get_app_user_id());

-- UPDATE: only the comment owner
DROP POLICY IF EXISTS "owner_update" ON rora_comments;
CREATE POLICY "owner_update" ON rora_comments
  FOR UPDATE
  TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- DELETE: only the comment owner
DROP POLICY IF EXISTS "owner_delete" ON rora_comments;
CREATE POLICY "owner_delete" ON rora_comments
  FOR DELETE
  TO authenticated
  USING (user_id = get_app_user_id());
