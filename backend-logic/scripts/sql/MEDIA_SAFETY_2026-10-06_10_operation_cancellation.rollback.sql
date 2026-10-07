-- Rollback for MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql.
--
-- Restores production's record_client_operation_v1 exactly, drops the guard
-- trigger, the cancel function and the tombstone table. Run after the
-- rollbacks of 14..11. Refuses while a tombstone exists unless
--   SET rora.media_safety_rollback_discard = 'yes';
-- (dropping tombstones would let a cancelled operation commit later).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_10_operation_cancellation.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE present boolean := false;
BEGIN
  IF to_regclass('public.client_operation_tombstones') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.client_operation_tombstones)' INTO present;
  END IF;
  IF present AND coalesce(current_setting('rora.media_safety_rollback_discard', true), '') <> 'yes' THEN
    RAISE EXCEPTION 'client_operation_tombstones_not_empty: set rora.media_safety_rollback_discard=yes to discard them';
  END IF;
END $$;

DROP TRIGGER IF EXISTS a_client_operation_guard ON public.main_messages;
DROP FUNCTION IF EXISTS public.client_operation_guard_v1();
DROP FUNCTION IF EXISTS public.cancel_client_operation_v1(bigint, text, uuid, text);

CREATE OR REPLACE FUNCTION "public"."record_client_operation_v1"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
declare row_value jsonb:=to_jsonb(new); begin
  if new.client_operation_id is not null then
    if new.client_request_hash is null or length(new.client_request_hash)<32 then raise exception 'operation fingerprint required'; end if;
    insert into public.client_operation_receipts(user_id,kind,operation_id,request_hash,result_id)
      values((row_value->>TG_ARGV[1])::bigint,TG_ARGV[0],new.client_operation_id,new.client_request_hash,new.id);
  end if;
  return new;
end $$;


DROP TABLE IF EXISTS public.client_operation_tombstones;

COMMIT;
