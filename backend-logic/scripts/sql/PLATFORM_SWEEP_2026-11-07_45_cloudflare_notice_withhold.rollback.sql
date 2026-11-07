-- Rollback of migration 45: drop the notice withhold function only. DATA-PRESERVING: every withhold it made stays in
-- force (the byte paths keep refusing those objects) and every event stays; only the operator releases a withhold
-- (release_media_withhold_v1). Without the function the portal action answers unavailable; nothing is unwithheld.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.withhold_media_object_v1(text,text,text,text);
COMMIT;
