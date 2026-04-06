-- Migration 043: Create verse_memberships table
-- Tracks which users belong to which verse instances
-- Also adds the deferred member_read_joined_verses policy on verses

-- ════════════════════════════════════════════════════════════════════
-- 1. Create verse_memberships table
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE public.verse_memberships (
  id             bigserial PRIMARY KEY,
  verse_id       bigint NOT NULL
                 REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  user_id        bigint NOT NULL,
  role           text NOT NULL DEFAULT 'member',
  subaccount_id  bigint
                 REFERENCES public.verse_sub_accounts(id) ON DELETE SET NULL,
  status         text NOT NULL DEFAULT 'active',
  joined_at      timestamptz NOT NULL DEFAULT now(),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Unique constraint: one membership per user per verse
ALTER TABLE public.verse_memberships
  ADD CONSTRAINT verse_memberships_verse_id_user_id_key
  UNIQUE (verse_id, user_id);

-- ════════════════════════════════════════════════════════════════════
-- 2. Indexes
-- ════════════════════════════════════════════════════════════════════

CREATE INDEX idx_verse_memberships_verse_id ON public.verse_memberships (verse_id);
CREATE INDEX idx_verse_memberships_user_id ON public.verse_memberships (user_id);
CREATE INDEX idx_verse_memberships_user_id_status ON public.verse_memberships (user_id, status);

-- ════════════════════════════════════════════════════════════════════
-- 3. RLS on verse_memberships
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE public.verse_memberships ENABLE ROW LEVEL SECURITY;

-- Policy 1: members can read memberships for verses they belong to
DROP POLICY IF EXISTS "member_read_verse_memberships" ON public.verse_memberships;
CREATE POLICY "member_read_verse_memberships"
  ON public.verse_memberships FOR SELECT TO authenticated
  USING (
    user_id = get_app_user_id()
    OR
    EXISTS (
      SELECT 1 FROM public.verse_memberships vm2
      WHERE vm2.verse_id = verse_memberships.verse_id
        AND vm2.user_id = get_app_user_id()
        AND vm2.status = 'active'
    )
  );

-- Policy 2: authenticated users can insert their own membership rows
DROP POLICY IF EXISTS "owner_insert_own_membership" ON public.verse_memberships;
CREATE POLICY "owner_insert_own_membership"
  ON public.verse_memberships FOR INSERT TO authenticated
  WITH CHECK (user_id = get_app_user_id());

-- Policy 3: verse owner can update role on memberships in their verse
DROP POLICY IF EXISTS "verse_owner_update_memberships" ON public.verse_memberships;
CREATE POLICY "verse_owner_update_memberships"
  ON public.verse_memberships FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_memberships.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

-- ════════════════════════════════════════════════════════════════════
-- 4. Deferred policy from migration 042: member_read_joined_verses
--    Now that verse_memberships exists, add this SELECT policy on verses
-- ════════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS "member_read_joined_verses" ON public.verses;
CREATE POLICY "member_read_joined_verses"
  ON public.verses FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.verse_memberships vm
      WHERE vm.verse_id = verses.verse_id
        AND vm.user_id = get_app_user_id()
        AND vm.status = 'active'
    )
  );
