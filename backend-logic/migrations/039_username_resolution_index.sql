-- Fix 4: Case-insensitive username index for /profile/resolve/:username route.
-- Every profile page load hits this lookup, so an index is critical.
-- The rora table stores usernames; ilike queries without an index cause full scans.

CREATE INDEX IF NOT EXISTS idx_rora_username_lower
  ON rora (LOWER(username));
