DO $$ BEGIN
 IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL
  OR to_regprocedure('public.expire_verse_dm_operations_v1(integer)') IS NOT NULL
 THEN RAISE EXCEPTION 'native_receipt_prelude_state_drift'; END IF;
END $$;
CREATE FUNCTION public.expire_verse_dm_operations_v1(p_limit integer DEFAULT 100) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL
 THEN RAISE EXCEPTION 'native_receipt_transition_incomplete'; END IF;
 RETURN 0; -- Proven no table, hence no native receipts to compact yet.
END $$;
REVOKE ALL ON FUNCTION public.expire_verse_dm_operations_v1(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_verse_dm_operations_v1(integer) TO service_role;
