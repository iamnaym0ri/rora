-- MAIN-B5 round 2, D8 (C5-2.08.4, C5-2.09.3): one engagement-settings row per
-- Verse, owned by Main and written only by the backend.
--
--   comments_members_only  B5-2.08.4: "Comments: members only", off by default.
--                          ONE setting: the profile post's settings sheet and
--                          the Verse's own owner settings both write this row.
--   anonymous_name         B5-2.09.3: the anonymous author's name, 1-30
--                          characters, trimmed; NULL shows "username".
--   anonymous_picture      B5-2.09.3: the anonymous author's picture URL; NULL
--                          shows the black default avatar. Written only after
--                          image moderation (a later unit); removable now.
--
-- WHAT THIS CHANGES: creates one NEW table. No existing table, row, function,
-- policy or grant is touched. RLS is enabled with no policy, and only
-- service_role (the backend's runtime identity) is granted, so browsers can
-- neither read nor write it. A missing row means every default.
--
-- Sensitivity: low (a new, empty, additive table; no rewrite, no RLS or grant
-- change on an existing table). Live catalog read 2026-10-19: no table of this
-- name; verses.verse_id is integer, rora.id bigint.
-- Rollback: MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.verse_engagement_settings (
  verse_id integer PRIMARY KEY REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  comments_members_only boolean NOT NULL DEFAULT false,
  anonymous_name text,
  anonymous_picture text,
  updated_by bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- NULL passes a CHECK, so both NULL and a valid value are spelled out.
  CONSTRAINT verse_engagement_settings_anonymous_name_check CHECK (
    anonymous_name IS NULL
    OR (anonymous_name = btrim(anonymous_name) AND char_length(anonymous_name) BETWEEN 1 AND 30)
  ),
  CONSTRAINT verse_engagement_settings_anonymous_picture_check CHECK (
    anonymous_picture IS NULL OR char_length(anonymous_picture) BETWEEN 1 AND 2048
  )
);

COMMENT ON TABLE public.verse_engagement_settings IS
  'MAIN-B5 round 2: per-Verse card engagement settings (members-only comments, anonymous author). Backend-only.';

ALTER TABLE public.verse_engagement_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.verse_engagement_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verse_engagement_settings TO service_role;

COMMIT;
