-- Migration 044: Create verse_invites table
-- Token-based invite system for user-created verses

-- ════════════════════════════════════════════════════════════════════
-- 1. Create verse_invites table
-- ════════════════════════════════════════════════════════════════════

CREATE TABLE public.verse_invites (
  id           bigserial PRIMARY KEY,
  verse_id     bigint NOT NULL
               REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  created_by   bigint NOT NULL,
  token        text NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  max_uses     integer,
  use_count    integer NOT NULL DEFAULT 0,
  revoked_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ════════════════════════════════════════════════════════════════════
-- 2. Indexes
-- ════════════════════════════════════════════════════════════════════

CREATE UNIQUE INDEX idx_verse_invites_token ON public.verse_invites (token);
CREATE INDEX idx_verse_invites_verse_id ON public.verse_invites (verse_id);
CREATE INDEX idx_verse_invites_created_by ON public.verse_invites (created_by);

-- ════════════════════════════════════════════════════════════════════
-- 3. RLS
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE public.verse_invites ENABLE ROW LEVEL SECURITY;

-- Policy 1: verse owner can manage (select, insert, update, delete) their verse's invites
DROP POLICY IF EXISTS "verse_owner_manage_invites" ON public.verse_invites;
CREATE POLICY "verse_owner_manage_invites"
  ON public.verse_invites FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_invites.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

-- Policy 2: any authenticated user can read an invite row by token
-- Token itself is the access control (secret URL), so this is intentionally broad
DROP POLICY IF EXISTS "authenticated_read_invite_by_token" ON public.verse_invites;
CREATE POLICY "authenticated_read_invite_by_token"
  ON public.verse_invites FOR SELECT TO authenticated
  USING (true);
