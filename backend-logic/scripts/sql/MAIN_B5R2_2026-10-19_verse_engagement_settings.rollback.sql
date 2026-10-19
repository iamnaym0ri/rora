-- Rollback of D8 (MAIN_B5R2_2026-10-19_verse_engagement_settings.sql).
-- Drops the settings table. Its rows are owner preferences only (members-only
-- comments, the anonymous author's name and picture URL); every Verse falls
-- back to the defaults (comments open to non-members of public Verses,
-- anonymous author "username"). Roll the API back first: the API answers the
-- settings routes 503 and reads defaults while the table is missing.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS public.verse_engagement_settings;
COMMIT;
