-- Migration 004: RLS policies for rora_posts
-- Defense-in-depth: backend uses service_role (bypasses RLS).
-- These policies protect against direct client / anon-key / Realtime access.

ALTER TABLE rora_posts ENABLE ROW LEVEL SECURITY;

-- SELECT: posts are public content, any authenticated user can read
DROP POLICY IF EXISTS "authenticated_select" ON rora_posts;
CREATE POLICY "authenticated_select" ON rora_posts
  FOR SELECT
  TO authenticated
  USING (true);

-- INSERT: only the post owner
DROP POLICY IF EXISTS "owner_insert" ON rora_posts;
CREATE POLICY "owner_insert" ON rora_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = get_app_user_id());

-- UPDATE: only the post owner
DROP POLICY IF EXISTS "owner_update" ON rora_posts;
CREATE POLICY "owner_update" ON rora_posts
  FOR UPDATE
  TO authenticated
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

-- DELETE: only the post owner
DROP POLICY IF EXISTS "owner_delete" ON rora_posts;
CREATE POLICY "owner_delete" ON rora_posts
  FOR DELETE
  TO authenticated
  USING (user_id = get_app_user_id());
