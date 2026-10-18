-- MAIN-B5 §1.4 (C5-1.4): RECEIPTED, IDEMPOTENT COMMENT EDITS AND PROFILE CREATES
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Proven on disposable PostgreSQL 17.6
-- (tests/mainBatch5CommentReceipts.pgproof.mjs). Applied only by the owner or
-- the owner's granted operator session, as one step of the MAIN-B5 release
-- proposal, BEFORE the backend that sends keyed edits is deployed.
--
-- SENSITIVITY: moderate. It widens one CHECK on the reliability ledger, adds
-- two nullable columns and a trigger to profile_verse_comments, and adds two
-- new service-role-only functions. No row is rewritten or deleted; RLS and the
-- grants of every existing table are unchanged; no foreign key is added (the
-- account-purge guard enumerates foreign keys, and none changes).
--
-- THE GAP (live catalog, 2026-10-18). `client_operation_receipts` records an
-- operation only when a row that carries `client_operation_id` is INSERTED
-- (`record_client_operation_v1` on rora_posts, rora_comments, main_messages).
-- An edit is an UPDATE through `mutate_owned_rora_comment_v1` /
-- `mutate_owned_profile_verse_comment_v1`, so it leaves no receipt, and
-- `profile_verse_comments` has no operation columns at all. A client whose edit
-- or Profile comment outcome is uncertain therefore cannot ask "did operation X
-- commit?" — it can only compare text, which a later edit from another device
-- makes wrong — and a blind resend of a Profile comment duplicates it.
--
-- THE CHANGE.
--   1. The ledger accepts three more kinds: main_comment_edit,
--      profile_verse_comment, profile_verse_comment_edit.
--   2. profile_verse_comments gets client_operation_id / client_request_hash
--      and the SAME receipt trigger the other three tables use.
--   3. *_v2 edit functions: identical to v1, plus — when an operation id is
--      given — the receipt is written in the same transaction as the update,
--      under the same advisory lock the insert trigger uses. A replay finds the
--      receipt and changes nothing ('receipt_exists'); the backend then answers
--      from the receipt, comparing the fingerprint with its key-rotation-aware
--      verifier. v1 stays for every existing caller.

-- LOCKING. One transaction. ALTER TABLE takes ACCESS EXCLUSIVE locks on
-- client_operation_receipts (CHECK) and profile_verse_comments (columns,
-- trigger) and holds them until COMMIT, including the VALIDATE scan of the
-- receipts table. Every statement here is catalog-only except that scan
-- (live: about 245 receipt rows), so the window is milliseconds; reads and
-- writes of both tables wait for it, bounded by lock_timeout. Nullable columns
-- without a default rewrite nothing.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.client_operation_receipts
  DROP CONSTRAINT IF EXISTS client_operation_receipts_kind_check;
ALTER TABLE public.client_operation_receipts
  ADD CONSTRAINT client_operation_receipts_kind_check
  CHECK (kind = ANY (ARRAY['main_message', 'main_post', 'main_comment',
    'main_comment_edit', 'profile_verse_comment', 'profile_verse_comment_edit'])) NOT VALID;
ALTER TABLE public.client_operation_receipts
  VALIDATE CONSTRAINT client_operation_receipts_kind_check;

ALTER TABLE public.profile_verse_comments
  ADD COLUMN IF NOT EXISTS client_operation_id uuid,
  ADD COLUMN IF NOT EXISTS client_request_hash text;

DROP TRIGGER IF EXISTS record_client_operation ON public.profile_verse_comments;
CREATE TRIGGER record_client_operation
  AFTER INSERT ON public.profile_verse_comments
  FOR EACH ROW EXECUTE FUNCTION public.record_client_operation_v1('profile_verse_comment', 'user_id');

CREATE OR REPLACE FUNCTION public.mutate_owned_rora_comment_v2(
  p_comment_id bigint, p_post_id bigint, p_user_id bigint, p_operation text, p_text text DEFAULT NULL::text,
  p_operation_id uuid DEFAULT NULL::uuid, p_request_hash text DEFAULT NULL::text)
 RETURNS TABLE(outcome text, result jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  target public.rora_comments%ROWTYPE;
  next_text text;
  op text := lower(trim(COALESCE(p_operation, '')));
BEGIN
  IF p_operation_id IS NOT NULL THEN
    IF op <> 'edit' THEN
      RETURN QUERY SELECT 'invalid_operation'::text, NULL::jsonb; RETURN;
    END IF;
    IF p_request_hash IS NULL OR length(p_request_hash) < 32 THEN
      RAISE EXCEPTION 'operation fingerprint required';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('client-op:'||p_user_id::text||':main_comment_edit:'||p_operation_id::text, 0));
    IF EXISTS (SELECT 1 FROM public.client_operation_receipts r
               WHERE r.user_id = p_user_id AND r.kind = 'main_comment_edit' AND r.operation_id = p_operation_id) THEN
      RETURN QUERY SELECT 'receipt_exists'::text, NULL::jsonb; RETURN;
    END IF;
  END IF;

  SELECT comment.* INTO target
  FROM public.rora_comments AS comment
  WHERE comment.id = p_comment_id
    AND comment.post_id = p_post_id
    AND comment.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::jsonb;
    RETURN;
  END IF;

  IF op = 'edit' THEN
    next_text := trim(COALESCE(p_text, ''));
    IF next_text = '' OR char_length(next_text) > 2000 THEN
      RETURN QUERY SELECT 'invalid_text'::text, to_jsonb(target);
      RETURN;
    END IF;
    UPDATE public.rora_comments AS comment
    SET text = next_text, edited_at = clock_timestamp()
    WHERE comment.id = target.id
    RETURNING comment.* INTO target;
    IF p_operation_id IS NOT NULL THEN
      INSERT INTO public.client_operation_receipts(user_id, kind, operation_id, request_hash, result_id)
      VALUES (p_user_id, 'main_comment_edit', p_operation_id, p_request_hash, target.id);
    END IF;
    RETURN QUERY SELECT 'updated'::text, to_jsonb(target);
    RETURN;
  END IF;

  IF op = 'delete' THEN
    DELETE FROM public.rora_comments AS comment WHERE comment.id = target.id;
    IF target.parent_comment_id IS NULL THEN
      UPDATE public.rora_posts AS post
      SET comment_count = greatest(0, COALESCE(post.comment_count, 0) - 1)
      WHERE post.id = p_post_id;
    END IF;
    RETURN QUERY SELECT 'deleted'::text, to_jsonb(target);
    RETURN;
  END IF;

  RETURN QUERY SELECT 'invalid_operation'::text, NULL::jsonb;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mutate_owned_profile_verse_comment_v2(
  p_comment_id bigint, p_verse_id bigint, p_user_id bigint, p_operation text, p_body text DEFAULT NULL::text,
  p_operation_id uuid DEFAULT NULL::uuid, p_request_hash text DEFAULT NULL::text)
 RETURNS TABLE(outcome text, result jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  target public.profile_verse_comments%ROWTYPE;
  next_body text;
  op text := lower(trim(COALESCE(p_operation, '')));
BEGIN
  IF p_operation_id IS NOT NULL THEN
    IF op <> 'edit' THEN
      RETURN QUERY SELECT 'invalid_operation'::text, NULL::jsonb; RETURN;
    END IF;
    IF p_request_hash IS NULL OR length(p_request_hash) < 32 THEN
      RAISE EXCEPTION 'operation fingerprint required';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('client-op:'||p_user_id::text||':profile_verse_comment_edit:'||p_operation_id::text, 0));
    IF EXISTS (SELECT 1 FROM public.client_operation_receipts r
               WHERE r.user_id = p_user_id AND r.kind = 'profile_verse_comment_edit' AND r.operation_id = p_operation_id) THEN
      RETURN QUERY SELECT 'receipt_exists'::text, NULL::jsonb; RETURN;
    END IF;
  END IF;

  SELECT comment.* INTO target FROM public.profile_verse_comments AS comment
  WHERE comment.id = p_comment_id AND comment.verse_id = p_verse_id AND comment.user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::jsonb; RETURN; END IF;
  IF op = 'edit' THEN
    next_body := trim(COALESCE(p_body, ''));
    IF next_body = '' OR char_length(next_body) > 2000 THEN
      RETURN QUERY SELECT 'invalid_body'::text, to_jsonb(target); RETURN;
    END IF;
    UPDATE public.profile_verse_comments AS comment SET body = next_body, edited_at = clock_timestamp()
    WHERE comment.id = target.id RETURNING comment.* INTO target;
    IF p_operation_id IS NOT NULL THEN
      INSERT INTO public.client_operation_receipts(user_id, kind, operation_id, request_hash, result_id)
      VALUES (p_user_id, 'profile_verse_comment_edit', p_operation_id, p_request_hash, target.id);
    END IF;
    RETURN QUERY SELECT 'updated'::text, to_jsonb(target); RETURN;
  END IF;
  IF op = 'delete' THEN
    DELETE FROM public.profile_verse_comments AS comment WHERE comment.id = target.id;
    RETURN QUERY SELECT 'deleted'::text, to_jsonb(target); RETURN;
  END IF;
  RETURN QUERY SELECT 'invalid_operation'::text, NULL::jsonb;
END;
$function$;

REVOKE ALL ON FUNCTION public.mutate_owned_rora_comment_v2(bigint, bigint, bigint, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mutate_owned_profile_verse_comment_v2(bigint, bigint, bigint, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_owned_rora_comment_v2(bigint, bigint, bigint, text, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mutate_owned_profile_verse_comment_v2(bigint, bigint, bigint, text, text, uuid, text) TO service_role;

COMMIT;
