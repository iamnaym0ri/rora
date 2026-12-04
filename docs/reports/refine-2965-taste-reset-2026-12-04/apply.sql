\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '15s';
-- #2965 (owner, 4 Dec): undo the z.19 reset smoke on test account 28 only. apply_verse_learning_reset re-holds
-- resetAt/tracking=false on every UPDATE, so it is skipped for this one statement, inside this transaction only.
ALTER TABLE public.verse_user_settings DISABLE TRIGGER apply_verse_learning_reset;
UPDATE public.verse_user_settings
   SET settings = CASE WHEN (settings->'taste') - 'resetAt' - 'tracking' = '{}'::jsonb THEN settings - 'taste'
                       ELSE jsonb_set(settings, '{taste}', (settings->'taste') - 'resetAt' - 'tracking') END
 WHERE user_id = 28 AND verse_type = 'aesthetics' AND settings #>> '{taste,resetAt}' = '2026-12-04T10:17:21.717263+00:00'
RETURNING 'updated', id, settings->'taste' AS taste, settings ? 'taste' AS has_taste;
ALTER TABLE public.verse_user_settings ENABLE TRIGGER apply_verse_learning_reset;
SELECT 'trigger', tgenabled FROM pg_trigger WHERE tgname = 'apply_verse_learning_reset';
SELECT 'allowed28', public.account_learning_allowed(28, 'aesthetics');
SELECT 'rows_with_reset', count(*) FROM public.verse_user_settings WHERE settings #>> '{taste,resetAt}' IS NOT NULL;
COMMIT;
