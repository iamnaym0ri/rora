-- PLATFORM-SWEEP 04 — CHILD-SAFETY-L1 database fallback for match evidence
-- (owner decision #1087, 29 Oct: no Railway volume). Pre-approved by the owner
-- (28 Oct, migrations); SENSITIVE: child-safety evidence, legal hold and
-- account-deletion semantics. Requires 01. No existing row is rewritten, no
-- existing grant or RLS changes.
--
-- WHY: at a match the API writes the sealed ciphertext and the replayable
-- record operation to the private `child-safety-evidence` bucket BEFORE any
-- database step (01, iMac review PS-SAFE-API-710/711). If that Storage write
-- fails, the evidence used to fall back to a local spool, which on Railway does
-- not survive a redeploy. The owner chose the database instead of a volume.
--
-- WHAT THIS ADDS:
--   1. child_safety_known_content_pending: one WRITE-ONCE row per match whose
--      Storage write failed. It holds:
--        - the exact record operation (the same RPC payload recovery replays;
--          metadata only, as the evidence row stores: never the bytes, never the
--          exact address or user agent, which exist only inside the seal);
--        - the sealed ciphertext (bytea) when it did not reach Storage, NULL
--          when it did. The API's sealer (evidenceSeal.js) does the encryption;
--          the CHECKs validate CONSISTENCY: a sealed row needs a well-formed
--          envelope (01's known_content_seal_envelope_valid_v1), and the bytes'
--          sha256, seal_sha256 and the envelope's contentCiphertextSha256 must
--          all agree. A metadata-only row (vendor test, or no seal key) has no
--          envelope, no digest and no bytes. iMac review PS-SAFE-API-714: every
--          comparison must be explicitly TRUE, so SQL NULL (a missing, empty or
--          partial envelope, or a NULL digest) can't pass a CHECK or the guard;
--        - preserve_until >= held_at + 1 year.
--      Rows can be as large as the largest upload (50,000,000 bytes today;
--      capped here at the evidence bucket's 64 MiB object limit).
--      RLS on, no policy, nothing granted to anon, authenticated or
--      service_role. Updates are refused (write-once). A delete is refused
--      until the match is recorded AND, for sealed evidence, the evidence row
--      says the bytes are preserved under the same digest: the database copy
--      is cleared only after a digest-checked store.
--   2. hold_known_content_pending_v1(evidence, operation, seal_sha256,
--      seal_base64): idempotent insert ('held'; a retry after a lost response
--      answers 'held' again; different content under the id answers 'conflict').
--   3. list_known_content_pending_v1(limit) (no ciphertext),
--      read_known_content_pending_seal_v1(evidence) (one ciphertext, base64),
--      clear_known_content_pending_v1(evidence, stored_sha256): recovery.
--   4. known_content_evidence_store_ready_v1(): the admission stage's readiness
--      probe (an unapplied 01 or 04 holds uploads).
--   5. account_child_safety_hold_v1 and child_safety_hold_guard_v1 (01) also
--      count pending rows, so a match held only in the database still blocks
--      the account purge and any delete of the account.
--   service_role EXECUTE on 2-4 and the hold function; nothing on the guards.
--
-- Rollback: PLATFORM_SWEEP_2026-10-28_04_known_content_pending.rollback.sql
-- (refuses while any pending row exists; restores 01's two functions).

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regclass('public.child_safety_known_content_evidence') IS NULL
     OR to_regprocedure('public.known_content_seal_digest_v1(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'migration_01_required';
  END IF;
END $$;

-- 1 ──────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.child_safety_known_content_pending (
  evidence_id       uuid        PRIMARY KEY,
  uploader_user_id  bigint,
  vendor_test       boolean     NOT NULL,
  held_at           timestamptz NOT NULL DEFAULT clock_timestamp(),
  preserve_until    timestamptz NOT NULL,
  operation         jsonb       NOT NULL,
  seal_sha256       text,
  seal_ciphertext   bytea,
  CONSTRAINT child_safety_known_content_pending_operation CHECK (
    jsonb_typeof(operation) = 'object' AND operation->>'p_evidence_id' = evidence_id::text AND octet_length(operation::text) <= 262144),
  CONSTRAINT child_safety_known_content_pending_one_year CHECK (preserve_until >= held_at + interval '1 year'),
  -- Metadata-only: no envelope and no digest. Sealed: a valid envelope whose
  -- digest IS seal_sha256 (explicitly true; NULL fails).
  CONSTRAINT child_safety_known_content_pending_digest CHECK (
    (seal_sha256 IS NULL AND coalesce(jsonb_typeof(operation->'p_evidence'->'envelope'), 'null') = 'null')
    OR (seal_sha256 IS NOT NULL AND coalesce(public.known_content_seal_digest_v1(operation->'p_evidence'->'envelope') = seal_sha256, false))),
  CONSTRAINT child_safety_known_content_pending_ciphertext CHECK (
    seal_ciphertext IS NULL
    OR coalesce(seal_sha256 IS NOT NULL AND octet_length(seal_ciphertext) BETWEEN 1 AND 67108864
                AND encode(sha256(seal_ciphertext), 'hex') = seal_sha256, false))
);
CREATE INDEX IF NOT EXISTS child_safety_known_content_pending_uploader_idx
  ON public.child_safety_known_content_pending (uploader_user_id, preserve_until) WHERE NOT vendor_test;
COMMENT ON TABLE public.child_safety_known_content_pending IS
  'CHILD-SAFETY-L1 (owner decision 29 Oct): the database fallback for a known-content match whose Storage write failed. Write-once; holds the API sealer''s ciphertext, with its digest and seal envelope validated as consistent; counts toward the account''s legal hold; deleted only by recovery after a digest-checked store. Restricted (RLS on, no grants).';
ALTER TABLE public.child_safety_known_content_pending ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_known_content_pending FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.known_content_pending_immutable_v1()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  RAISE EXCEPTION 'known_content_pending_immutable' USING ERRCODE = 'P0001';
END $function$;
DROP TRIGGER IF EXISTS child_safety_known_content_pending_immutable ON public.child_safety_known_content_pending;
CREATE TRIGGER child_safety_known_content_pending_immutable BEFORE UPDATE ON public.child_safety_known_content_pending
  FOR EACH ROW EXECUTE FUNCTION public.known_content_pending_immutable_v1();

-- The database copy is the last copy until Storage holds it: no delete (by any
-- role or code version) before the match is recorded and, for sealed evidence,
-- the evidence row says the bytes are preserved under this exact digest.
CREATE OR REPLACE FUNCTION public.known_content_pending_guard_v1()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE e public.child_safety_known_content_evidence;
BEGIN
  SELECT * INTO e FROM public.child_safety_known_content_evidence x WHERE x.evidence_id = OLD.evidence_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'known_content_pending_unsettled' USING ERRCODE = 'P0001'; END IF;
  -- iMac review PS-SAFE-API-714: refuse unless settlement is explicitly TRUE
  -- (a NULL from a missing or partial seal refuses too).
  IF OLD.seal_sha256 IS NOT NULL
     AND (e.bytes_preserved AND public.known_content_seal_digest_v1(e.seal) = OLD.seal_sha256) IS NOT TRUE THEN
    RAISE EXCEPTION 'known_content_pending_unsettled' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $function$;
DROP TRIGGER IF EXISTS child_safety_known_content_pending_guard ON public.child_safety_known_content_pending;
CREATE TRIGGER child_safety_known_content_pending_guard BEFORE DELETE ON public.child_safety_known_content_pending
  FOR EACH ROW EXECUTE FUNCTION public.known_content_pending_guard_v1();

-- 2 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.hold_known_content_pending_v1(
  p_evidence_id uuid, p_operation jsonb, p_seal_sha256 text, p_seal_base64 text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_bytes bytea;
  v_op jsonb;
  v_sha text;
BEGIN
  IF p_evidence_id IS NULL OR p_operation IS NULL OR p_operation->>'p_evidence_id' IS DISTINCT FROM p_evidence_id::text THEN
    RAISE EXCEPTION 'pending_operation_mismatch';
  END IF;
  IF p_seal_base64 IS NOT NULL THEN v_bytes := decode(p_seal_base64, 'base64'); END IF;
  INSERT INTO public.child_safety_known_content_pending
    (evidence_id, uploader_user_id, vendor_test, held_at, preserve_until, operation, seal_sha256, seal_ciphertext)
  VALUES (p_evidence_id, nullif(p_operation->>'p_uploader', '')::bigint,
          coalesce((p_operation->'p_match'->>'vendorTest')::boolean, false),
          clock_timestamp(), clock_timestamp() + interval '1 year', p_operation, p_seal_sha256, v_bytes)
  ON CONFLICT (evidence_id) DO NOTHING;
  IF FOUND THEN RETURN 'held'; END IF;
  -- The id exists: a retry after a lost response is the same operation and digest.
  SELECT p.operation, p.seal_sha256 INTO v_op, v_sha FROM public.child_safety_known_content_pending p WHERE p.evidence_id = p_evidence_id;
  IF v_op = p_operation AND v_sha IS NOT DISTINCT FROM p_seal_sha256 THEN RETURN 'held'; END IF;
  RETURN 'conflict';
END $function$;

-- 3 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.list_known_content_pending_v1(p_limit integer)
  RETURNS TABLE (evidence_id uuid, operation jsonb, seal_sha256 text, has_ciphertext boolean, held_at timestamptz)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT p.evidence_id, p.operation, p.seal_sha256, p.seal_ciphertext IS NOT NULL, p.held_at
    FROM public.child_safety_known_content_pending p
   ORDER BY p.held_at, p.evidence_id
   LIMIT least(greatest(coalesce(p_limit, 0), 0), 50);
$function$;

CREATE OR REPLACE FUNCTION public.read_known_content_pending_seal_v1(p_evidence_id uuid)
  RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT translate(encode(p.seal_ciphertext, 'base64'), E'\n', '')
    FROM public.child_safety_known_content_pending p WHERE p.evidence_id = p_evidence_id;
$function$;

CREATE OR REPLACE FUNCTION public.clear_known_content_pending_v1(p_evidence_id uuid, p_stored_sha256 text)
  RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_sha text;
BEGIN
  SELECT p.seal_sha256 INTO v_sha FROM public.child_safety_known_content_pending p WHERE p.evidence_id = p_evidence_id;
  IF NOT FOUND THEN RETURN true; END IF;
  IF v_sha IS NOT NULL AND p_stored_sha256 IS DISTINCT FROM v_sha THEN RAISE EXCEPTION 'evidence_digest_mismatch'; END IF;
  -- child_safety_known_content_pending_guard refuses unless the match is settled.
  DELETE FROM public.child_safety_known_content_pending WHERE evidence_id = p_evidence_id;
  RETURN true;
END $function$;

-- 4 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.known_content_evidence_store_ready_v1()
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT to_regclass('public.child_safety_known_content_evidence') IS NOT NULL
     AND to_regclass('public.child_safety_known_content_alerts') IS NOT NULL
     AND to_regclass('public.child_safety_known_content_pending') IS NOT NULL;
$function$;

-- 5 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint)
  RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT max(h.until) FROM (
    SELECT e.preserve_until AS until FROM public.child_safety_known_content_evidence e
     WHERE e.uploader_user_id = p_user_id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp()
    UNION ALL
    SELECT p.preserve_until FROM public.child_safety_known_content_pending p
     WHERE p.uploader_user_id = p_user_id AND NOT p.vendor_test AND p.preserve_until > clock_timestamp()
  ) h;
$function$;

CREATE OR REPLACE FUNCTION public.child_safety_hold_guard_v1()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e
              WHERE e.uploader_user_id = OLD.id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp())
     OR EXISTS (SELECT 1 FROM public.child_safety_known_content_pending p
              WHERE p.uploader_user_id = OLD.id AND NOT p.vendor_test AND p.preserve_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'child_safety_legal_hold' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $function$;

REVOKE ALL ON FUNCTION public.hold_known_content_pending_v1(uuid, jsonb, text, text),
                       public.list_known_content_pending_v1(integer),
                       public.read_known_content_pending_seal_v1(uuid),
                       public.clear_known_content_pending_v1(uuid, text),
                       public.known_content_evidence_store_ready_v1(),
                       public.known_content_pending_immutable_v1(),
                       public.known_content_pending_guard_v1()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.known_content_pending_immutable_v1(), public.known_content_pending_guard_v1() FROM service_role;
GRANT EXECUTE ON FUNCTION public.hold_known_content_pending_v1(uuid, jsonb, text, text),
                          public.list_known_content_pending_v1(integer),
                          public.read_known_content_pending_seal_v1(uuid),
                          public.clear_known_content_pending_v1(uuid, text),
                          public.known_content_evidence_store_ready_v1()
  TO service_role;

COMMIT;
