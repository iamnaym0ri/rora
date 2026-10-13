-- PROPOSED, NOT APPLIED TO A SHARED DATABASE.
-- Feed Batch 1: exact native comment + existing main_comment receipt, atomic.
-- Apply only under the separately approved API/database rollout described in
-- rollout.md. Existing native functions, tables, RLS and grants are unchanged.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.create_recipe_comment_reliable_v1(
  p_recipe text,
  p_verse_id bigint,
  p_work_id bigint,
  p_actor_user_id bigint,
  p_text text,
  p_parent_comment_id bigint,
  p_operation_id uuid,
  p_request_hash text
)
RETURNS public.rora_comments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_comment public.rora_comments%ROWTYPE;
BEGIN
  IF p_recipe IS NULL OR p_recipe NOT IN ('reader', 'showcase_wall')
     OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_operation_id IS NULL OR p_request_hash IS NULL OR length(p_request_hash) < 32
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid native comment operation';
  END IF;

  -- Same lock/key as the canonical receipt trigger, preserving existing
  -- tombstone protections. Main comments are not cancellable through the API.
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'client-op:' || p_actor_user_id::text || ':main_comment:' || p_operation_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.client_operation_tombstones
              WHERE user_id = p_actor_user_id AND kind = 'main_comment' AND operation_id = p_operation_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS10', MESSAGE = 'operation_cancelled';
  END IF;
  IF EXISTS (SELECT 1 FROM public.client_operation_receipts
              WHERE user_id = p_actor_user_id AND kind = 'main_comment' AND operation_id = p_operation_id) THEN
    -- API re-reads this receipt and checks its keyed fingerprint (including
    -- key rotation), expiry and current visibility before returning a replay.
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'native comment operation already committed';
  END IF;

  IF p_recipe = 'reader' THEN
    SELECT * INTO v_comment FROM public.create_reader_comment_v1(
      p_verse_id, p_work_id, p_actor_user_id, p_text, p_parent_comment_id);
  ELSE
    SELECT * INTO v_comment FROM public.create_showcase_comment_v1(
      p_verse_id, p_work_id, p_actor_user_id, p_text, p_parent_comment_id);
  END IF;
  -- The unchanged native functions do not set client_operation_id, so their
  -- INSERT trigger does not write a receipt. This INSERT is in the SAME
  -- transaction as the native comment and root counter; failure rolls back all.
  INSERT INTO public.client_operation_receipts(user_id, kind, operation_id, request_hash, result_id)
  VALUES (p_actor_user_id, 'main_comment', p_operation_id, p_request_hash, v_comment.id);
  RETURN v_comment;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)
  TO service_role;
COMMENT ON FUNCTION public.create_recipe_comment_reliable_v1(text,bigint,bigint,bigint,text,bigint,uuid,text)
  IS 'Native Reader/Showcase comment and canonical main_comment receipt in one transaction.';
NOTIFY pgrst, 'reload schema';
COMMIT;
