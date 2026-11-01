-- PLATFORM-SWEEP migration 22 (release 2.2; CS6-ROOM-RETRY, android #1603 release22-contract-request.json;
-- PS-SAFE-API-912; contract cs6-room-retry-2026-11-01.1).
--
-- Why: a native Verse room message whose media check could not be completed ends 'failed' (migration 20, G2)
-- and its Retry is a NEW send (20's header: the client deletes the failed copy through the ordinary owned
-- delete). The legacy room send (POST /verses/chat/send) has no durable operation identity, so a lost reply can
-- make a second copy, and the client cannot prove the replacement exists before it deletes the original.
--
-- What it does, in one transaction (additive; nothing existing is rewritten):
--   1. verse_chat_operation_receipts (user_id, operation_id) -> message_id (and replaces_message_id): written
--      ONLY by the AFTER INSERT trigger in the same transaction as the message; UNIQUE(message_id) and
--      UNIQUE(replaces_message_id) = at most one replacement per original, enforced by the database.
--   2. verse_chat_operation_tombstones (user_id, operation_id): a cancelled operation; written only by
--      cancel_verse_chat_operation_v1, under the same advisory lock as the insert, so a late insert of a
--      cancelled operation is refused and a cancel after a commit answers committed.
--   3. verse_chat_messages gains three NULLABLE columns (catalog only, no rewrite): client_operation_id,
--      client_request_hash, replaces_message_id. An insert that sets none of them behaves exactly as today.
--   4. BEFORE INSERT a_verse_chat_operation_guard: with an operation, the advisory lock, the tombstone check and,
--      for a replacement, the original's checks under FOR UPDATE: it exists; same sender persona and account;
--      same verse type, channel key, room and channel; its latest media admission is 'failed'; it is not removed
--      or quarantined by moderation; no OTHER operation already replaced it. A replacement needs an operation.
--   5. AFTER INSERT record_verse_chat_operation: the receipt (a second insert of the same operation fails 23505
--      on the receipt key, so the whole insert aborts and the API replays the existing receipt).
--
-- Sensitivity: SENSITIVE (two triggers on an existing table on the room write path; new tables holding
-- per-user operation records). Pre-approved class (owner A3). It only adds refusals for inserts that opt in.
-- Locks: ALTER TABLE ... ADD COLUMN (nullable, no default) and CREATE TRIGGER take a brief ACCESS EXCLUSIVE /
-- SHARE ROW EXCLUSIVE lock on verse_chat_messages, catalog only; lock_timeout 5s. No backfill, no row read.
-- Deletion: both tables are PURGE by user_id in roraArch/contracts/accountDeletion.js (same release).
-- Retention: 30 days, as client_operation_receipts (the API's retention job prunes both tables).
-- Rollback: PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.rollback.sql (lock-first; refuses while any
-- receipt, tombstone or message operation column holds data; then removes everything this file added).
-- Proof: tests/verseChatOperations.pgproof.mjs (disposable postgres:17).

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('public.verse_chat_messages') IS NULL OR to_regclass('public.verse_sub_accounts') IS NULL
     OR to_regclass('public.media_admissions') IS NULL OR to_regclass('public.moderation_subject_state') IS NULL THEN
    RAISE EXCEPTION 'migration 22: a prerequisite table is missing';
  END IF;
  IF to_regclass('public.verse_chat_operation_receipts') IS NOT NULL OR to_regclass('public.verse_chat_operation_tombstones') IS NOT NULL THEN
    RAISE EXCEPTION 'migration 22: already applied (a table exists)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.verse_chat_messages'::regclass AND NOT attisdropped
              AND attname IN ('client_operation_id', 'client_request_hash', 'replaces_message_id')) THEN
    RAISE EXCEPTION 'migration 22: verse_chat_messages already has an operation column';
  END IF;
END
$$;

CREATE TABLE public.verse_chat_operation_receipts (
  user_id bigint NOT NULL,
  operation_id uuid NOT NULL,
  request_hash text NOT NULL CONSTRAINT verse_chat_operation_receipts_hash_check CHECK (length(request_hash) >= 32),
  message_id uuid NOT NULL,
  replaces_message_id uuid,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT verse_chat_operation_receipts_pkey PRIMARY KEY (user_id, operation_id),
  CONSTRAINT verse_chat_operation_receipts_message_key UNIQUE (message_id),
  CONSTRAINT verse_chat_operation_receipts_replaces_key UNIQUE (replaces_message_id)
);
CREATE INDEX verse_chat_operation_receipts_retention ON public.verse_chat_operation_receipts (created_at);
COMMENT ON TABLE public.verse_chat_operation_receipts IS
  'PLATFORM-SWEEP 22: one row per reliable native room send (Idempotency-Key), written by the insert trigger in the message''s own transaction; replaces_message_id is unique: one replacement per failed original. No content.';

CREATE TABLE public.verse_chat_operation_tombstones (
  user_id bigint NOT NULL,
  operation_id uuid NOT NULL,
  cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reason text CONSTRAINT verse_chat_operation_tombstones_reason_check CHECK (reason IS NULL OR length(reason) <= 80),
  CONSTRAINT verse_chat_operation_tombstones_pkey PRIMARY KEY (user_id, operation_id)
);
CREATE INDEX verse_chat_operation_tombstones_retention ON public.verse_chat_operation_tombstones (cancelled_at);

ALTER TABLE public.verse_chat_operation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_chat_operation_tombstones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.verse_chat_operation_receipts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.verse_chat_operation_tombstones FROM PUBLIC, anon, authenticated;
-- Reads, and the retention prune. Rows are written only by the two definer functions below.
GRANT SELECT, DELETE ON TABLE public.verse_chat_operation_receipts TO service_role;
GRANT SELECT, DELETE ON TABLE public.verse_chat_operation_tombstones TO service_role;

ALTER TABLE public.verse_chat_messages
  ADD COLUMN client_operation_id uuid,
  ADD COLUMN client_request_hash text,
  ADD COLUMN replaces_message_id uuid;

CREATE FUNCTION public.verse_chat_operation_guard_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_uid bigint;
  v_orig public.verse_chat_messages%ROWTYPE;
  v_orig_uid bigint;
  v_admission text;
  v_visibility text;
  v_decision text;
BEGIN
  IF NEW.client_operation_id IS NULL THEN
    IF NEW.replaces_message_id IS NOT NULL OR NEW.client_request_hash IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS12', MESSAGE = 'replacement_requires_operation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.client_request_hash IS NULL OR length(NEW.client_request_hash) < 32 THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS12', MESSAGE = 'operation_fingerprint_required';
  END IF;
  SELECT s.user_id INTO v_uid FROM public.verse_sub_accounts s WHERE s.id = NEW.sender_subaccount_id;
  IF v_uid IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS12', MESSAGE = 'operation_sender_unknown';
  END IF;
  -- The receipt, a cancel and every insert of this operation serialize on one lock (to COMMIT).
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'verse-chat-op:' || v_uid::text || ':' || NEW.client_operation_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.verse_chat_operation_tombstones t
              WHERE t.user_id = v_uid AND t.operation_id = NEW.client_operation_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS10', MESSAGE = 'operation_cancelled';
  END IF;
  IF NEW.replaces_message_id IS NOT NULL THEN
    SELECT m.* INTO v_orig FROM public.verse_chat_messages m WHERE m.id = NEW.replaces_message_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_original_unavailable';
    END IF;
    SELECT s.user_id INTO v_orig_uid FROM public.verse_sub_accounts s WHERE s.id = v_orig.sender_subaccount_id;
    IF v_orig.sender_subaccount_id IS DISTINCT FROM NEW.sender_subaccount_id OR v_orig_uid IS DISTINCT FROM v_uid THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_original_not_owned';
    END IF;
    IF v_orig.verse_type IS DISTINCT FROM NEW.verse_type OR v_orig.channel_key IS DISTINCT FROM NEW.channel_key
       OR v_orig.room_id IS DISTINCT FROM NEW.room_id OR v_orig.channel_id IS DISTINCT FROM NEW.channel_id THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_target_mismatch';
    END IF;
    SELECT a.state INTO v_admission FROM public.media_admissions a
     WHERE a.subject_type = 'verse_chat_message' AND a.subject_id = v_orig.id::text
     ORDER BY a.admitted_at DESC NULLS LAST, a.updated_at DESC NULLS LAST
     LIMIT 1;
    IF v_admission IS DISTINCT FROM 'failed' THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_original_not_failed';
    END IF;
    SELECT ms.visibility_state, ms.decision_state INTO v_visibility, v_decision FROM public.moderation_subject_state ms
     WHERE ms.subject_type = 'verse_chat_message' AND ms.subject_id = v_orig.id::text;
    IF v_visibility IN ('removed', 'quarantined') OR v_decision = 'actioned' THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_original_removed';
    END IF;
    IF EXISTS (SELECT 1 FROM public.verse_chat_operation_receipts r
                WHERE r.replaces_message_id = NEW.replaces_message_id
                  AND NOT (r.user_id = v_uid AND r.operation_id = NEW.client_operation_id)) THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'replacement_exists';
    END IF;
  END IF;
  RETURN NEW;
END
$function$;

CREATE FUNCTION public.record_verse_chat_operation_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_uid bigint;
BEGIN
  IF NEW.client_operation_id IS NULL THEN RETURN NEW; END IF;
  SELECT s.user_id INTO v_uid FROM public.verse_sub_accounts s WHERE s.id = NEW.sender_subaccount_id;
  -- 23505 on the receipt key = this operation already committed: the insert aborts and the API replays it.
  INSERT INTO public.verse_chat_operation_receipts (user_id, operation_id, request_hash, message_id, replaces_message_id)
  VALUES (v_uid, NEW.client_operation_id, NEW.client_request_hash, NEW.id, NEW.replaces_message_id);
  RETURN NEW;
END
$function$;

CREATE FUNCTION public.cancel_verse_chat_operation_v1(p_user bigint, p_operation uuid, p_reason text DEFAULT 'client_cancelled')
 RETURNS TABLE(state text, message_id uuid, cancelled_at timestamptz)
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_message uuid; v_at timestamptz;
BEGIN
  IF p_user IS NULL OR p_user <= 0 OR p_operation IS NULL THEN
    RAISE EXCEPTION 'invalid_operation_reference';
  END IF;
  -- Waits for an insert of this operation that is still in flight.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'verse-chat-op:' || p_user::text || ':' || p_operation::text, 0));
  SELECT r.message_id INTO v_message FROM public.verse_chat_operation_receipts r
   WHERE r.user_id = p_user AND r.operation_id = p_operation;
  IF v_message IS NOT NULL THEN
    RETURN QUERY SELECT 'committed'::text, v_message, NULL::timestamptz;
    RETURN;
  END IF;
  INSERT INTO public.verse_chat_operation_tombstones (user_id, operation_id, reason)
  VALUES (p_user, p_operation, left(coalesce(p_reason, 'client_cancelled'), 80))
  ON CONFLICT ON CONSTRAINT verse_chat_operation_tombstones_pkey DO NOTHING;
  SELECT t.cancelled_at INTO v_at FROM public.verse_chat_operation_tombstones t
   WHERE t.user_id = p_user AND t.operation_id = p_operation;
  RETURN QUERY SELECT 'cancelled'::text, NULL::uuid, v_at;
END
$function$;

REVOKE ALL ON FUNCTION public.verse_chat_operation_guard_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_verse_chat_operation_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_verse_chat_operation_v1(bigint, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_verse_chat_operation_v1(bigint, uuid, text) TO service_role;

-- "a_" sorts before every existing BEFORE INSERT trigger on the table, so the guard runs first.
CREATE TRIGGER a_verse_chat_operation_guard BEFORE INSERT ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.verse_chat_operation_guard_v1();
CREATE TRIGGER record_verse_chat_operation AFTER INSERT ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.record_verse_chat_operation_v1();

COMMIT;
