-- Rollback of PLATFORM_SWEEP 04 (CHILD-SAFETY-L1 database evidence fallback).
-- Data-preserving: it REFUSES while any pending row exists (a pending row may be
-- the only copy of sealed evidence under a legal hold; recovery clears it after
-- a digest-checked store in Storage). With no rows it restores 01's
-- account_child_safety_hold_v1 and child_safety_hold_guard_v1 bodies exactly
-- (their grants are kept by CREATE OR REPLACE) and removes the table and its
-- functions. Roll back 04 BEFORE 01 (01's rollback refuses while this table
-- exists). Code from 04 onward probes known_content_evidence_store_ready_v1, so
-- after this rollback that code holds uploads (fail closed) until the API is
-- rolled back too.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
-- PS-SEC-DB-063 lock-first: begin
-- Every table the guard below reads is locked ACCESS EXCLUSIVE first and held until COMMIT, so a write
-- still in flight must finish before the guard reads (it then sees the row and refuses), or the lock is
-- not obtained within lock_timeout and nothing changes. READ COMMITTED (forced above) gives the guard a
-- fresh snapshot after the locks are held. A table that is absent is skipped, as the guard skips it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.child_safety_known_content_pending'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
DO $$
BEGIN
  IF to_regclass('public.child_safety_known_content_pending') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.child_safety_known_content_pending) THEN
    RAISE EXCEPTION 'known_content_pending_present: refusing to drop evidence held in the database fallback';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint)
  RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT max(e.preserve_until) FROM public.child_safety_known_content_evidence e
   WHERE e.uploader_user_id = p_user_id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp();
$function$;

CREATE OR REPLACE FUNCTION public.child_safety_hold_guard_v1()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e
              WHERE e.uploader_user_id = OLD.id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'child_safety_legal_hold' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $function$;

DROP FUNCTION IF EXISTS public.known_content_evidence_store_ready_v1();
DROP FUNCTION IF EXISTS public.clear_known_content_pending_v1(uuid, text);
DROP FUNCTION IF EXISTS public.read_known_content_pending_seal_v1(uuid);
DROP FUNCTION IF EXISTS public.list_known_content_pending_v1(integer);
DROP FUNCTION IF EXISTS public.hold_known_content_pending_v1(uuid, jsonb, text, text);
DROP TABLE IF EXISTS public.child_safety_known_content_pending;
DROP FUNCTION IF EXISTS public.known_content_pending_guard_v1();
DROP FUNCTION IF EXISTS public.known_content_pending_immutable_v1();
COMMIT;
