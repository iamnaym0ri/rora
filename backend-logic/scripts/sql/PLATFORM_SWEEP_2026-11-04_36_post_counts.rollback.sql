-- Roll the API back first. Retain this read-only helper and ALL data; remove
-- runtime entry. No DROP, row write, emptiness guard or table lock is needed.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
 IF obj_description(to_regprocedure('public.post_counts_for_reader_v1(bigint,bigint[])'),'pg_proc')
     IS DISTINCT FROM 'PLATFORM-SWEEP migration36: API-authorized post count aggregate' THEN
  RAISE EXCEPTION 'unexpected_post_counts_function';
 END IF;
END $guard$;
REVOKE ALL ON FUNCTION public.post_counts_for_reader_v1(bigint,bigint[]) FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
