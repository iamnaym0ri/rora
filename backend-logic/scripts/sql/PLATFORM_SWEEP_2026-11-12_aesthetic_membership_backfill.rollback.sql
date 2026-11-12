-- ROLLBACK of PLATFORM_SWEEP_2026-11-12_aesthetic_membership_backfill.sql: removes exactly the memberships that
-- backfill inserted (tagged metadata.backfill) and that still have the shape it wrote (active member of verse 1).
-- A membership the person or the app changed since (left, banned, another role) is kept. Rolling this back makes those
-- accounts answer "No subaccount found" again until they next enter the Verse with the fixed API.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DELETE FROM public.verse_memberships
 WHERE verse_id = 1
   AND metadata->>'backfill' = 'aesthetic-membership-2026-11-12'
   AND status = 'active'
   AND role = 'member';
COMMIT;
