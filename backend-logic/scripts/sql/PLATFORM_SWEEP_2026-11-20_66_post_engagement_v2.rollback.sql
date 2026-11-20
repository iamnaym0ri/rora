-- Release 2.2.19n, migration 66 rollback: removes post_engagement_v2. The 2.2.19n API falls back to v1 (top-level
-- comments, no viewerViewed) when v2 is missing, so this can run before or after the API rollback.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.post_engagement_v2(bigint,bigint[]);
COMMIT;
