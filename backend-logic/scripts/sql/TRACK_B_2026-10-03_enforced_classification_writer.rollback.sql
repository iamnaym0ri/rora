-- Rollback for TRACK_B_2026-10-03_enforced_classification_writer.sql.
--
-- Production had none of these objects before the migration (verified on the
-- current-schema restore brought to production's state: no trigger named
-- rora_posts_enforced_classification and no function named
-- guard_enforced_classification_v1 or set_post_content_classification_v1), so
-- rolling back is dropping them. Idempotent.
--
-- What it does NOT undo: classifications already written stay in
-- rora_posts.metadata.contentClassification and keep being honoured by every
-- read path and by the media_content_restrictions fence. After a rollback the
-- portal's classify action answers 503 (the writer is gone) and an ordinary
-- Verse edit could again drop the key, so roll the code back with it, or
-- re-apply.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_enforced_classification_writer.rollback.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP TRIGGER IF EXISTS rora_posts_enforced_classification ON public.rora_posts;
DROP FUNCTION IF EXISTS public.set_post_content_classification_v1(bigint, text, uuid, uuid, text, text[], jsonb);
DROP FUNCTION IF EXISTS public.guard_enforced_classification_v1();

COMMIT;

NOTIFY pgrst, 'reload schema';
