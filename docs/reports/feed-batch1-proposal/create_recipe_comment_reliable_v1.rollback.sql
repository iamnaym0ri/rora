-- PROPOSED rollback, separately operator-authorized only.
-- First remove dependent clients / disable new keyed submissions. Keep ALL
-- comments and receipts so prior operations remain recoverable and deduped.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DROP FUNCTION IF EXISTS public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text);
NOTIFY pgrst, 'reload schema';
COMMIT;
