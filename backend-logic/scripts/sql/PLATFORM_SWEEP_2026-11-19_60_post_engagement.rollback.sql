-- Release 2.2.19k, migration 60 rollback: removes post_engagement_v1. The API falls back to the cached columns when
-- the read is missing, so roll the API back first only if you want the 2.2.19j numbers exactly.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.post_engagement_v1(bigint,bigint[]);
COMMIT;
