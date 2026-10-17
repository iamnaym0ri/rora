-- MAIN-B4 fix round, owner directive 2026-10-17 05:30Z (section 4).
-- OWNER-APPLIED ROW CHANGE. Agents never run this.
-- My Library (Verse 303, owner account 28): works 3449-3452 are legacy Reader
-- scaffold containers written at Verse birth with rora_posts.visibility='private'
-- (owner-only). Joined members (account 30) therefore see none of them.
-- 'followers' is Reader's members-only value: the Reader collection and Main's
-- Verse post rule both admit active members and the owner; non-members of the
-- public Verse 303 still cannot read these works. Nothing else changes: no body,
-- media, metadata, updated_at, membership or other Verse's rows.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f reader-303-members-visibility.sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $b4$
DECLARE changed integer;
BEGIN
  UPDATE public.rora_posts SET visibility = 'followers'
   WHERE id IN (3449, 3450, 3451, 3452) AND verse_id = '303' AND user_id = 28
     AND verse_type = 'self_verse' AND visibility = 'private'
     AND metadata->'reader'->>'kind' = 'work' AND metadata->'reader'->>'archivedAt' IS NULL;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed NOT IN (0, 4) THEN
    RAISE EXCEPTION 'B4 Reader 303 visibility drift: % rows matched, expected 4 (or 0 on replay)', changed;
  END IF;
  RAISE NOTICE 'B4 Reader 303 works set to members-only: % (expected 4; replay 0)', changed;
END $b4$;
SELECT id, verse_id, user_id, visibility FROM public.rora_posts WHERE id IN (3449, 3450, 3451, 3452) ORDER BY id;
COMMIT;
