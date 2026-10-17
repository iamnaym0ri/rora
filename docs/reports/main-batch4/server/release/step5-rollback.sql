-- MAIN-B4 step 5 data rollback: restore the six reviewed before-values ONLY,
-- and only on rows still holding the values step 5 wrote (later owner edits are
-- left alone). Run BEFORE rolling the API back to B. Memberships, personas and
-- the media-function addition are untouched (the addition is redundant under
-- the restored audience; restoring its prior definition is a separate decision).
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
UPDATE public.verses SET visibility = 'public'
 WHERE verse_id IN (1,2,3,4) AND visibility = 'invite_only' AND builder_config->>'privacy' IS NULL;
UPDATE public.verses SET visibility = 'public', builder_config = jsonb_set(builder_config, '{privacy}', '"public"'::jsonb)
 WHERE verse_id = 13 AND visibility = 'invite_only' AND builder_config->>'privacy' = 'invite_only';
UPDATE public.verses SET visibility = 'unlisted', builder_config = jsonb_set(builder_config, '{privacy}', '"unlisted"'::jsonb)
 WHERE verse_id = 139 AND visibility = 'invite_only' AND builder_config->>'privacy' = 'invite_only';
-- Expect 6 rows restored in total (4 + 1 + 1). If fewer, a row was edited after
-- step 5: inspect it with verify-readonly.sql STEP 5 before deciding.
SELECT verse_id, visibility, builder_config->>'privacy' AS privacy
FROM public.verses WHERE verse_id IN (1,2,3,4,13,139) ORDER BY verse_id;
COMMIT;
