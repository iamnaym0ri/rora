-- Rollback for reader-303-members-visibility.sql: restore owner-only, but only on
-- rows still holding the value that change wrote (later owner edits are kept).
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f reader-303-members-visibility-rollback.sql
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
UPDATE public.rora_posts SET visibility = 'private'
 WHERE id IN (3449, 3450, 3451, 3452) AND verse_id = '303' AND user_id = 28 AND visibility = 'followers';
SELECT id, visibility FROM public.rora_posts WHERE id IN (3449, 3450, 3451, 3452) ORDER BY id;
COMMIT;
