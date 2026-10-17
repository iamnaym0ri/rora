// REVIEW PROPOSAL ONLY. No CLI and no production execution. Each phase is an
// operator-approved transaction; see the single Batch 4 release proposal.
// First install this no-table prelude, then deploy lifecycle compatibility B.
// It leaves the old purge manifest valid and makes B's retention pass safe
// before the table exists. Never reapply it after the receipt schema.
const nativeLifecyclePreludeBody = String.raw`
BEGIN
 IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL
 THEN RAISE EXCEPTION 'native_receipt_transition_incomplete'; END IF;
 RETURN 0; -- Proven no table, hence no native receipts to compact yet.
END `;
export const batch4NativeLifecyclePreludeSql = String.raw`
DO $$ BEGIN
 IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL
  OR to_regprocedure('public.expire_verse_dm_operations_v1(integer)') IS NOT NULL
 THEN RAISE EXCEPTION 'native_receipt_prelude_state_drift'; END IF;
END $$;
CREATE FUNCTION public.expire_verse_dm_operations_v1(p_limit integer DEFAULT 100) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$${nativeLifecyclePreludeBody}$$;
REVOKE ALL ON FUNCTION public.expire_verse_dm_operations_v1(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expire_verse_dm_operations_v1(integer) TO service_role;
`;

// Apply only after all API/lifecycle workers serve B (or a compatible source).
// Table creation and replacement of the prelude are one atomic transaction.
export const batch4NativeMessageSql = String.raw`
DO $$ BEGIN
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.expire_verse_dm_operations_v1(integer)'))
    IS DISTINCT FROM $prelude_body$${nativeLifecyclePreludeBody}$prelude_body$
 THEN RAISE EXCEPTION 'native_receipt_transition_preflight'; END IF;
END $$;
CREATE TABLE public.verse_dm_operation_receipts (
 user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
 operation_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expired_at timestamptz, request_hash text, verse_key text, verse_id bigint,
 thread_id uuid, sender_subaccount_id bigint, result_id uuid,
 PRIMARY KEY(user_id,operation_id),
 CHECK ((expired_at IS NULL AND request_hash IS NOT NULL AND verse_key IS NOT NULL
   AND thread_id IS NOT NULL AND sender_subaccount_id IS NOT NULL AND result_id IS NOT NULL)
  OR (expired_at IS NOT NULL AND request_hash IS NULL AND verse_key IS NULL AND verse_id IS NULL
   AND thread_id IS NULL AND sender_subaccount_id IS NULL AND result_id IS NULL))
);
-- Deliberately no message/thread/seat FK: deleting a result never permits replay.
CREATE INDEX verse_dm_operation_retention ON public.verse_dm_operation_receipts(created_at) WHERE expired_at IS NULL;
ALTER TABLE public.verse_dm_operation_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.verse_dm_operation_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,DELETE ON public.verse_dm_operation_receipts TO service_role;

CREATE OR REPLACE FUNCTION public.expire_verse_dm_operations_v1(p_limit integer DEFAULT 100) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE n integer;
BEGIN
 WITH due AS (SELECT user_id,operation_id FROM public.verse_dm_operation_receipts
  WHERE expired_at IS NULL AND created_at<=clock_timestamp()-interval '30 days'
  ORDER BY created_at LIMIT greatest(1,least(200,p_limit)) FOR UPDATE SKIP LOCKED)
 UPDATE public.verse_dm_operation_receipts r SET expired_at=clock_timestamp(),request_hash=NULL,
  verse_key=NULL,verse_id=NULL,thread_id=NULL,sender_subaccount_id=NULL,result_id=NULL
 FROM due WHERE r.user_id=due.user_id AND r.operation_id=due.operation_id;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;

-- Only the backend identity can call this. Target and stage snapshots were
-- resolved by the API; repeat authority, stage and hold checks in the commit.
CREATE FUNCTION public.commit_staged_verse_dm_v1(p_user bigint,p_operation uuid,p_hash text,p_target jsonb,p_message jsonb,p_stages jsonb)
RETURNS public.verse_dm_operation_receipts
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE receipt public.verse_dm_operation_receipts; st public.media_upload_stages; expected jsonb;
 seat public.verse_sub_accounts; msg public.dm_messages;
 thread uuid:=(p_target->>'threadId')::uuid; sender bigint:=(p_target->>'subaccountId')::bigint;
 vid bigint:=(p_target->>'verseId')::bigint; vkey text:=p_target->>'verseKey'; reply uuid:=(p_message->>'reply_to_message_id')::uuid;
BEGIN
 IF p_user IS NULL OR p_user<=0 OR p_operation IS NULL OR p_hash IS NULL OR length(p_hash) NOT BETWEEN 20 AND 512
  OR thread IS NULL OR sender IS NULL OR vkey IS NULL THEN RAISE EXCEPTION 'invalid_operation_identity'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-dm-operation:'||p_user||':'||p_operation,0));
 SELECT * INTO receipt FROM public.verse_dm_operation_receipts WHERE user_id=p_user AND operation_id=p_operation FOR UPDATE;
 -- Return the original verifier even across key rotation. API verifies it with
 -- its recorded key before answering. Conflicting callers cannot change data.
 IF FOUND THEN RETURN receipt; END IF;
 IF public.media_account_unavailable_v1(p_user) IS DISTINCT FROM false THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
 SELECT * INTO seat FROM public.verse_sub_accounts WHERE id=sender AND user_id=p_user FOR SHARE;
 IF NOT FOUND OR seat.deactivated_at IS NOT NULL OR seat.purged_at IS NOT NULL
  OR seat.verse_id IS DISTINCT FROM vid OR seat.versetype IS DISTINCT FROM vkey
  OR (vkey='aesthetic_club' AND vid IS NULL) THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
 IF vid IS NOT NULL THEN
  PERFORM 1 FROM public.verses WHERE verse_id=vid AND status='active' FOR SHARE;
  IF NOT FOUND OR public.media_verse_is_available_v1(vid) IS DISTINCT FROM true THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
  PERFORM 1 FROM public.verse_memberships WHERE verse_id=vid AND user_id=p_user AND subaccount_id=sender AND status='active' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
 END IF;
 PERFORM 1 FROM public.dm_threads WHERE id=thread AND verse_type=vkey FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
 PERFORM 1 FROM public.dm_members WHERE thread_id=thread AND subaccount_id=sender FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'operation_target_unavailable'; END IF;
 IF EXISTS(SELECT 1 FROM public.dm_members m LEFT JOIN public.verse_sub_accounts a ON a.id=m.subaccount_id
  WHERE m.thread_id=thread AND (a.user_id IS NULL OR public.contact_allowed_v1(p_user,a.user_id) IS DISTINCT FROM true)) THEN
  RAISE EXCEPTION 'blocked_user'; END IF;
 IF reply IS NOT NULL THEN
  PERFORM 1 FROM public.dm_messages m WHERE m.id=reply AND m.thread_id=thread
   AND (m.visible_at IS NOT NULL OR m.sender_subaccount_id=sender)
   AND public.contact_allowed_v1(p_user,public.contact_content_actor_v1('verse_dm_message',m.id::text))
   AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state ms WHERE ms.subject_type='verse_dm_message'
     AND ms.subject_id=m.id::text AND (ms.visibility_state='removed' OR (ms.visibility_state='soft_hidden' AND m.sender_subaccount_id<>sender))) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'reply_target_unavailable'; END IF;
 END IF;
 IF jsonb_typeof(p_stages) IS DISTINCT FROM 'array' OR jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4
  OR jsonb_array_length(p_stages)<>(SELECT count(DISTINCT value->>'id') FROM jsonb_array_elements(p_stages))
  OR jsonb_typeof(p_message->'attachments') IS DISTINCT FROM 'array'
  OR jsonb_array_length(p_message->'attachments')<>jsonb_array_length(p_stages)
  OR p_message->'media_admission'->>'v' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'invalid_staged_message'; END IF;
 -- Lock in one order; cleanup/finalize cannot race the stage decision.
 FOR expected IN SELECT value FROM jsonb_array_elements(p_stages) ORDER BY value->>'id' LOOP
  SELECT * INTO st FROM public.media_upload_stages WHERE id=(expected->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR st.status<>'stored' OR st.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'media_upload_expired'; END IF;
  IF st.owner_user_id<>p_user OR st.authority<>'owned' OR st.intended_audience<>'owner'
   OR st.object_id IS NULL OR st.size_bytes NOT BETWEEN 1 AND 50000000
   OR (to_jsonb(st) - ARRAY['status','expires_at','created_at','published_at','rights_status']) @> expected IS NOT TRUE
   OR left(st.object_key,length('verse-dm/'||vkey||'/'||coalesce(vid::text,'predefined')||'/'||thread||'/'||sender||'/'||p_user||'/staged-v1/'||p_operation||'/'))
    <> 'verse-dm/'||vkey||'/'||coalesce(vid::text,'predefined')||'/'||thread||'/'||sender||'/'||p_user||'/staged-v1/'||p_operation||'/'
  THEN RAISE EXCEPTION 'media_upload_key_conflict'; END IF;
 END LOOP;
 INSERT INTO public.dm_messages(id,thread_id,sender_subaccount_id,content,content_enc,attachments,
  media_url,media_type,media_storage_provider,media_storage_bucket,media_storage_object_key,reply_to_message_id,media_admission)
 VALUES((p_message->>'id')::uuid,thread,sender,p_message->>'content',p_message->>'content_enc',p_message->'attachments',
  p_message->>'media_url',p_message->>'media_type',p_message->>'media_storage_provider',p_message->>'media_storage_bucket',
  p_message->>'media_storage_object_key',reply,p_message->'media_admission') RETURNING * INTO msg;
 -- An absent/disabled hold or finalizer is a rollback, never publish-then-delete.
 IF msg.visible_at IS NOT NULL OR msg.media_admission->>'admissionId' IS NULL
  OR NOT EXISTS(SELECT 1 FROM public.media_admissions WHERE id=(msg.media_admission->>'admissionId')::uuid
   AND subject_type='verse_dm_message' AND subject_id=msg.id::text AND owner_user_id=p_user AND state IN ('checking','awaiting_review'))
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_stages) e LEFT JOIN public.media_upload_stages s ON s.id=(e->>'id')::uuid
    WHERE s.status IS DISTINCT FROM 'published') THEN RAISE EXCEPTION 'admission_not_enforced'; END IF;
 INSERT INTO public.verse_dm_operation_receipts(user_id,operation_id,request_hash,verse_key,verse_id,thread_id,sender_subaccount_id,result_id)
 VALUES(p_user,p_operation,p_hash,vkey,vid,thread,sender,msg.id) RETURNING * INTO receipt;
 RETURN receipt;
END $$;
REVOKE ALL ON FUNCTION public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb),public.expire_verse_dm_operations_v1(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb),public.expire_verse_dm_operations_v1(integer) TO service_role;
`;
