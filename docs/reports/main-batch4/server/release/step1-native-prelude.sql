-- MAIN-B4 step 1: native no-table compactor prelude
-- Owner/operator only, per docs/reports/main-batch4/server/release-proposal.md.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
-- Any error aborts psql and rolls the whole transaction back.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
-- >>> batch4NativeLifecyclePreludeSql sha256=550e45e80357ec77050893b5d09ea514df07ffe7672e41fbc25210edf96c74e9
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
-- <<< batch4NativeLifecyclePreludeSql

COMMIT;
