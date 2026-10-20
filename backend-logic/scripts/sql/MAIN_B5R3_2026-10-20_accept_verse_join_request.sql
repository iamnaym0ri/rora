-- MAIN-B5 round 3, D12 (C5-3.04, owner answer B1; iMac review #502 R1, U4):
-- accepting a join request is ONE transaction.
--
-- accept_verse_join_request_v1 locks the request row FOR UPDATE and acts only
-- when that row is still this attempt's acceptance in progress
-- (status 'approved', metadata.acceptance.state 'in_progress',
-- metadata.acceptance.attempt = p_attempt) and the caller still owns the
-- Verse. Then, in the same transaction, it creates the membership through the
-- existing ensure_self_verse_identity_v1 (idempotent; it refuses a banned
-- member) and marks the acceptance 'done'. Otherwise it changes NOTHING and
-- says why: 'superseded' (another attempt holds or finished it, the request
-- was cancelled, released or decided), 'missing', or 'not_owner'.
--
-- So an attempt that was taken over can never create a membership afterwards,
-- and a membership and its "done" commit together or not at all. A raise in
-- the identity function (ban, invalid input) rolls the whole call back.
--
-- New function only: no table, row, grant or policy on an existing object
-- changes. SECURITY DEFINER with a pinned search_path, like the identity
-- function it calls; EXECUTE for service_role only (the backend's runtime
-- identity). Sensitive by kind (it creates memberships); pre-approved under
-- owner answer E3 as the implementation of B1.
CREATE OR REPLACE FUNCTION public.accept_verse_join_request_v1(
  p_request_id bigint,
  p_attempt text,
  p_owner_user_id bigint,
  p_profiledata jsonb
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_request public.verse_join_requests%ROWTYPE;
  v_verse public.verses%ROWTYPE;
  v_subaccount public.verse_sub_accounts%ROWTYPE;
  v_existed boolean;
BEGIN
  IF p_request_id IS NULL OR p_request_id <= 0 OR COALESCE(btrim(p_attempt), '') = ''
     OR p_owner_user_id IS NULL OR p_owner_user_id <= 0 THEN
    RETURN jsonb_build_object('outcome', 'missing');
  END IF;

  SELECT * INTO v_request
    FROM public.verse_join_requests
   WHERE id = p_request_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'missing');
  END IF;
  IF v_request.status <> 'approved'
     OR v_request.metadata #>> '{acceptance,state}' IS DISTINCT FROM 'in_progress'
     OR v_request.metadata #>> '{acceptance,attempt}' IS DISTINCT FROM p_attempt THEN
    RETURN jsonb_build_object('outcome', 'superseded', 'status', v_request.status,
      'acceptance', v_request.metadata #>> '{acceptance,state}');
  END IF;

  SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_request.verse_id;
  IF NOT FOUND OR v_verse.owner_user_id IS DISTINCT FROM p_owner_user_id THEN
    RETURN jsonb_build_object('outcome', 'not_owner');
  END IF;

  v_existed := EXISTS (
    SELECT 1 FROM public.verse_memberships
     WHERE verse_id = v_request.verse_id AND user_id = v_request.requester_user_id
       AND status = 'active' AND subaccount_id IS NOT NULL);

  v_subaccount := public.ensure_self_verse_identity_v1(
    v_request.requester_user_id, v_request.verse_id::bigint, v_verse.template_key,
    COALESCE(p_profiledata, '{}'::jsonb), '{}'::jsonb, 'member');

  UPDATE public.verse_join_requests
     SET metadata = jsonb_set(metadata, '{acceptance}',
       (metadata -> 'acceptance') || jsonb_build_object('state', 'done', 'completedAt', clock_timestamp()))
   WHERE id = v_request.id;

  RETURN jsonb_build_object('outcome', 'accepted', 'created', NOT v_existed, 'subaccountId', v_subaccount.id);
END;
$function$;

REVOKE ALL ON FUNCTION public.accept_verse_join_request_v1(bigint, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_verse_join_request_v1(bigint, text, bigint, jsonb) TO service_role;
