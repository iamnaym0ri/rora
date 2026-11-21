-- REFINEMENT List 01 S4, migration 67 rollback: removes the GIPHY reference column (every Look Into picker GIF sent
-- since 2.2.19q disappears from its message; the message and its text stay). Roll the API back to a build without
-- List 01 S4 first: S4 reads and writes provider_gif.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.dm_messages DROP CONSTRAINT IF EXISTS dm_messages_provider_gif_giphy;
ALTER TABLE public.dm_messages DROP COLUMN IF EXISTS provider_gif;
COMMIT;
