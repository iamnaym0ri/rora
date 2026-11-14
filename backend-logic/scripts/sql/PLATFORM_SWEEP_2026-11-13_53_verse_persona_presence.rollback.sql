-- Rollback of migration 53 (release 2.2.18). Safe with either API: 2.2.17a never reads the table, and 2.2.18 treats
-- its absence as "no heartbeat recorded" (presence reads offline). Drops only the presence rows (last heartbeats).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS public.verse_persona_presence;
COMMIT;
