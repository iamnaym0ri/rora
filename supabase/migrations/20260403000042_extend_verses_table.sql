-- Migration 042: Extend verses table for user-created Verse instances
-- Adds ownership, slug, template, visibility, status, governance columns
-- Backfills slug from payload->>'id' for existing rows
-- Enables RLS with ownership and visibility policies

-- ════════════════════════════════════════════════════════════════════
-- STEP 1: Rename payload → compiled_payload
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE public.verses
  RENAME COLUMN payload TO compiled_payload;

-- ════════════════════════════════════════════════════════════════════
-- STEP 2: Add new columns
-- ════════════════════════════════════════════════════════════════════

-- owner_user_id: nullable for now because existing 4 predefined verses
-- have no owner assigned yet. FK to rora(id) matches existing pattern.
ALTER TABLE public.verses
  ADD COLUMN owner_user_id bigint;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'verses_owner_user_id_fkey'
      AND table_name = 'verses'
  ) THEN
    ALTER TABLE public.verses
      ADD CONSTRAINT verses_owner_user_id_fkey
      FOREIGN KEY (owner_user_id) REFERENCES rora(id) ON DELETE SET NULL;
  END IF;
END $$;

-- slug: add nullable first, backfill, then constrain
ALTER TABLE public.verses
  ADD COLUMN slug text;

-- Backfill slug from compiled_payload->>'id' for existing rows
UPDATE public.verses
  SET slug = compiled_payload->>'id'
  WHERE slug IS NULL;

-- Now enforce NOT NULL and UNIQUE
ALTER TABLE public.verses
  ALTER COLUMN slug SET NOT NULL;

ALTER TABLE public.verses
  ADD COLUMN template_key text NOT NULL DEFAULT 'aesthetics';

ALTER TABLE public.verses
  ADD COLUMN visibility text NOT NULL DEFAULT 'invite_only';

ALTER TABLE public.verses
  ADD COLUMN status text NOT NULL DEFAULT 'active';

ALTER TABLE public.verses
  ADD COLUMN builder_config jsonb;

ALTER TABLE public.verses
  ADD COLUMN payload_version integer NOT NULL DEFAULT 1;

ALTER TABLE public.verses
  ADD COLUMN governance jsonb NOT NULL DEFAULT '{"ads":"never","roraCanIndex":false,"roraCanRecommend":false,"specUpgrades":"owner_approval"}'::jsonb;

-- ════════════════════════════════════════════════════════════════════
-- STEP 3: Indexes
-- ════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_verses_owner_user_id ON public.verses (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_verses_template_key ON public.verses (template_key);
CREATE INDEX IF NOT EXISTS idx_verses_status ON public.verses (status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_verses_slug_unique ON public.verses (slug);

-- ════════════════════════════════════════════════════════════════════
-- STEP 4: RLS Policies
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE public.verses ENABLE ROW LEVEL SECURITY;

-- Policy 1: anyone authenticated can read active public verses
DROP POLICY IF EXISTS "public_read_active_public_verses" ON public.verses;
CREATE POLICY "public_read_active_public_verses"
  ON public.verses FOR SELECT TO authenticated
  USING (status = 'active' AND visibility = 'public');

-- Policy 2: owner can read their own verses (any status)
DROP POLICY IF EXISTS "owner_read_own_verses" ON public.verses;
CREATE POLICY "owner_read_own_verses"
  ON public.verses FOR SELECT TO authenticated
  USING (owner_user_id = get_app_user_id());

-- Policy 3 (member_read_joined_verses): DEFERRED to migration 043
-- Requires verse_memberships table which does not exist yet.

-- Policy 4: owner can update their own verse
DROP POLICY IF EXISTS "owner_update_own_verses" ON public.verses;
CREATE POLICY "owner_update_own_verses"
  ON public.verses FOR UPDATE TO authenticated
  USING (owner_user_id = get_app_user_id())
  WITH CHECK (owner_user_id = get_app_user_id());

-- Policy 5: authenticated users can insert (creation endpoint handles business logic)
DROP POLICY IF EXISTS "authenticated_insert_verses" ON public.verses;
CREATE POLICY "authenticated_insert_verses"
  ON public.verses FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = get_app_user_id());

-- No DELETE policy. Verses are archived, never deleted.
