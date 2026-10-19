-- Rollback of D8 (MAIN_B5R2_2026-10-19_verse_engagement_settings.sql).
-- Drops the settings table. Its rows are owner preferences only (members-only
-- comments, the anonymous author's name and picture URL); every Verse falls
-- back to the defaults (comments open to non-members of public Verses,
-- anonymous author "username"). Roll the API back first: the API answers the
-- settings routes 503 and reads defaults while the table is missing.
-- D10 makes the media authority read this table: roll D10 back first.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
DECLARE fn regprocedure := to_regprocedure('public.authorize_owned_media_v4(uuid,bigint)');
BEGIN
  IF fn IS NOT NULL THEN
    IF position('verse_engagement_settings' IN pg_get_functiondef(fn)) > 0 THEN
      RAISE EXCEPTION 'D8 rollback refused: D10 is applied (authorize_owned_media_v4 reads verse_engagement_settings); roll D10 back first';
    END IF;
  END IF;
END
$guard$;
DROP TABLE IF EXISTS public.verse_engagement_settings;
COMMIT;
