-- Roll back API first. Preserve every owner's preference/revision, columns and
-- constraint. Disable only the new runtime mutation entry; no DROP/data loss.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
 IF obj_description(to_regprocedure('public.set_verse_content_policy_v1(integer,bigint,boolean,bigint)'),'pg_proc')
 IS DISTINCT FROM 'PLATFORM-SWEEP migration37: owner content policy' THEN
  RAISE EXCEPTION 'unexpected_content_policy_function'; END IF;
END $guard$;
REVOKE ALL ON FUNCTION public.set_verse_content_policy_v1(integer,bigint,boolean,bigint) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
