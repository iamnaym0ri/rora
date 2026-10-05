-- Revert application callers before removing this additive RPC.
BEGIN;
DROP FUNCTION IF EXISTS public.save_main_content_v1(bigint,bigint,text,text,jsonb,jsonb);
DROP FUNCTION IF EXISTS public.delete_owned_main_content_v1(bigint, bigint[]);
NOTIFY pgrst, 'reload schema';
COMMIT;
