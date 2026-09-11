-- =====================================================================
-- 2026-06-21 — Verse Resources R6 (Private Storage + Signed URL Access)
-- =====================================================================
--
-- Background
-- ----------
-- R1 (docs/reports/platform-reconstruction/verse-resources-r1-core-backend-report.md
-- / the 2026-06-20_verse_resources.sql substrate) shipped resource file
-- storage as **public-safe only**: file/image/pdf bytes live in the
-- world-readable `rora-media` bucket and `storage_public_url` is NOT a
-- secret. Visibility gated *listing/discovery*, never the raw bytes. R5
-- certified V1 with that as the headline caveat.
--
-- R6 adds a permission-gated **private storage + signed URL** path so
-- members/owner_only file resources no longer expose a permanent public
-- URL. This migration is the only schema change R6 needs:
--
--   * verse_resources.storage_access_mode  text  NOT NULL DEFAULT 'public'
--       'public'  → bytes in the public bucket, openable via storage_public_url
--       'private' → bytes in the private bucket, openable ONLY via a
--                   short-lived signed URL minted by the access endpoint
--                   (GET /verses/:id/resources/:resourceId/access) after a
--                   canViewResource permission check. storage_public_url is
--                   NULL for these rows.
--
-- The new column is purely additive and backward compatible. Existing rows
-- (all public-safe) take the 'public' default, so nothing about legacy
-- behavior changes until a new private upload is made.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. Create the private storage bucket (manual Supabase step — SQL cannot
--    create storage buckets safely; see "Manual Supabase storage setup").
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- The resource model/service degrade gracefully if this column is absent
-- (the select simply omits it and the service treats missing as 'public'),
-- and they fail *closed and loudly* — never silently public — if a private
-- upload is attempted while the private bucket is unprovisioned.
--
-- Rollback
-- --------
--   ALTER TABLE verse_resources
--     DROP CONSTRAINT IF EXISTS verse_resources_storage_access_mode_chk;
--   ALTER TABLE verse_resources
--     DROP COLUMN IF EXISTS storage_access_mode;
-- (Private-bucket objects, if any, would need separate cleanup in Supabase.)
-- =====================================================================

-- ─── storage_access_mode column ──────────────────────────────────────
-- Default 'public' so every pre-R6 row (all public-safe) is correctly
-- classified with no backfill query required.
ALTER TABLE verse_resources
  ADD COLUMN IF NOT EXISTS storage_access_mode text NOT NULL DEFAULT 'public';

-- Constrain to the two supported modes. Added idempotently.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'verse_resources_storage_access_mode_chk'
      AND table_name = 'verse_resources'
  )
  THEN
    ALTER TABLE verse_resources
      ADD CONSTRAINT verse_resources_storage_access_mode_chk
      CHECK (storage_access_mode IN ('public','private'));
  END IF;
END $$;

-- Explicit (idempotent) backfill. The DEFAULT already set every existing
-- row to 'public' at ADD COLUMN time; this restates intent and is safe to
-- re-run. Non-file rows (link/text) are 'public' too — the column only has
-- meaning for file/image/pdf rows but is uniformly defaulted for simplicity.
UPDATE verse_resources
   SET storage_access_mode = 'public'
 WHERE storage_access_mode IS NULL;

-- Helpful partial index for "how many private files does this verse hold?"
-- diagnostics/overview reads. Cheap and additive.
CREATE INDEX IF NOT EXISTS verse_resources_verse_access_mode_idx
  ON verse_resources (verse_id, storage_access_mode);

-- Reload PostgREST's schema cache so the new column is selectable via the API.
NOTIFY pgrst, 'reload schema';

-- =====================================================================
-- Manual Supabase storage setup (REQUIRED — cannot be expressed in SQL)
-- =====================================================================
-- Create a PRIVATE storage bucket so member/owner_only resource bytes are
-- not world-readable. Defaults assumed by the backend
-- (backend-logic/shared/resourceStorage.js):
--
--   bucket name : rora-resource-private
--                 (override with env SUPABASE_RESOURCE_PRIVATE_BUCKET)
--   public      : OFF  (this is the whole point — no public URL)
--   file size   : >= 12 MB (matches RESOURCE_MAX_SIZE_BYTES)
--
-- Required policy posture:
--   * service role (SUPABASE_SERVICE_ROLE_KEY) may upload + create signed
--     URLs + read + delete. The backend only ever touches this bucket
--     through the service-role admin client, never the browser.
--   * anon / authenticated client roles must NOT be able to list or read
--     objects directly. Access is exclusively via the backend access
--     endpoint, which returns a short-lived signed URL.
--
-- Supabase dashboard:
--   Storage → New bucket → name "rora-resource-private", Public = off.
--   (Service-role uploads/signed URLs work without extra RLS policies; only
--    add SELECT/INSERT policies if you intend non-service-role access, which
--    R6 does NOT.)
--
-- After the bucket exists, set VERSE_RESOURCE_PRIVATE_STORAGE=1 in the
-- backend environment to mark private storage as provisioned for the
-- diagnostics/overview surfaces (the code path itself is always active).
-- =====================================================================
