-- MAIN-B4 step 3: atomic four-schema bundle
-- Owner/operator only, per docs/reports/main-batch4/server/release-proposal.md.
-- psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <this file>
-- Any error aborts psql and rolls the whole transaction back.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
-- >>> batch4NativeMessageSql sha256=95a8f42bb351abc4e6ab9739a66b7ad41f00a8013b923a36cfd0a1b0177ed177
DO $$ BEGIN
 IF (SELECT prosrc FROM pg_proc WHERE oid=to_regprocedure('public.expire_verse_dm_operations_v1(integer)'))
    IS DISTINCT FROM $prelude_body$
BEGIN
 IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL
 THEN RAISE EXCEPTION 'native_receipt_transition_incomplete'; END IF;
 RETURN 0; -- Proven no table, hence no native receipts to compact yet.
END $prelude_body$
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
-- <<< batch4NativeMessageSql

-- >>> batch4HubLimitSql sha256=8e1aadeb4f67e253320b6a7c2937cfb876490eb77e8706d736971fa08bb3439a
ALTER TABLE public.channel_hub_attachment_stages DROP CONSTRAINT channel_hub_attachment_stages_size_bytes_check;
ALTER TABLE public.channel_hub_attachment_stages ADD CONSTRAINT channel_hub_attachment_stages_size_bytes_check CHECK(size_bytes BETWEEN 1 AND 50000000);
ALTER TABLE public.channel_hub_message_attachments DROP CONSTRAINT channel_hub_message_attachments_size_bytes_check;
ALTER TABLE public.channel_hub_message_attachments ADD CONSTRAINT channel_hub_message_attachments_size_bytes_check CHECK(size_bytes BETWEEN 1 AND 50000000);
CREATE OR REPLACE FUNCTION public.allocate_channel_hub_attachment_stage(
  p_stage_id uuid,
  p_actor_user_id bigint,
  p_verse_id bigint,
  p_room_id bigint,
  p_channel_id bigint,
  p_sender_subaccount_id bigint,
  p_action_id uuid,
  p_ordinal smallint,
  p_storage_bucket text,
  p_storage_object_key text,
  p_display_name text,
  p_media_class text,
  p_mime_type text,
  p_size_bytes bigint,
  p_sha256 text
)
RETURNS TABLE (
  stage_id uuid, actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
  action_id uuid, ordinal smallint, storage_bucket text, storage_object_key text,
  display_name text, media_class text, mime_type text, size_bytes bigint, sha256 text,
  stage_status text, expires_at timestamptz, committed_message_id uuid, replayed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE v_existing public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  IF p_stage_id IS NULL OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_verse_id IS NULL OR p_verse_id <= 0 OR p_room_id IS NULL OR p_room_id <= 0
     OR p_channel_id IS NULL OR p_channel_id <= 0 OR p_sender_subaccount_id IS NULL OR p_sender_subaccount_id <= 0
     OR p_action_id IS NULL OR p_ordinal <> 0 OR p_storage_bucket IS NULL OR length(p_storage_bucket) NOT BETWEEN 1 AND 128
     OR p_storage_object_key IS NULL OR p_display_name IS NULL OR length(p_display_name) NOT BETWEEN 1 AND 255
     OR p_media_class NOT IN ('image','document')
     OR p_mime_type NOT IN ('image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain')
     OR p_size_bytes NOT BETWEEN 1 AND 50000000 OR p_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;

  PERFORM public.assert_channel_hub_attachment_write_authority(
    p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_actor_user_id::text || ':' || p_verse_id::text || ':' || p_action_id::text, 0
  ));

  SELECT s.* INTO v_existing FROM public.channel_hub_attachment_stages s
   WHERE s.actor_user_id=p_actor_user_id AND s.verse_id=p_verse_id
     AND s.action_id=p_action_id AND s.ordinal=p_ordinal FOR UPDATE;
  IF FOUND THEN
    IF v_existing.room_id <> p_room_id OR v_existing.channel_id <> p_channel_id
       OR v_existing.sender_subaccount_id <> p_sender_subaccount_id
       OR v_existing.display_name <> p_display_name OR v_existing.media_class <> p_media_class
       OR v_existing.mime_type <> p_mime_type OR v_existing.size_bytes <> p_size_bytes
       OR v_existing.sha256 <> p_sha256 OR v_existing.storage_bucket <> p_storage_bucket THEN
      RAISE EXCEPTION USING ERRCODE='R4B01', MESSAGE='channel_hub_attachment_action_conflict';
    END IF;
    IF v_existing.status IN ('failed','cleanup_pending','cleaned') OR (
      v_existing.status <> 'committed' AND v_existing.expires_at <= clock_timestamp()
    ) THEN RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable'; END IF;
    RETURN QUERY SELECT v_existing.id,v_existing.actor_user_id,v_existing.verse_id,v_existing.room_id,
      v_existing.channel_id,v_existing.action_id,v_existing.ordinal,v_existing.storage_bucket,
      v_existing.storage_object_key,v_existing.display_name,v_existing.media_class,v_existing.mime_type,
      v_existing.size_bytes,v_existing.sha256,v_existing.status,v_existing.expires_at,
      v_existing.committed_message_id,true;
    RETURN;
  END IF;

  INSERT INTO public.channel_hub_attachment_stages (
    id,actor_user_id,verse_id,room_id,channel_id,sender_subaccount_id,action_id,ordinal,
    storage_bucket,storage_object_key,display_name,media_class,mime_type,size_bytes,sha256,status,expires_at
  ) VALUES (
    p_stage_id,p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id,p_action_id,p_ordinal,
    p_storage_bucket,p_storage_object_key,p_display_name,p_media_class,p_mime_type,p_size_bytes,p_sha256,
    'initiated',clock_timestamp()+interval '24 hours'
  ) RETURNING * INTO v_existing;
  RETURN QUERY SELECT v_existing.id,v_existing.actor_user_id,v_existing.verse_id,v_existing.room_id,
    v_existing.channel_id,v_existing.action_id,v_existing.ordinal,v_existing.storage_bucket,
    v_existing.storage_object_key,v_existing.display_name,v_existing.media_class,v_existing.mime_type,
    v_existing.size_bytes,v_existing.sha256,v_existing.status,v_existing.expires_at,
    v_existing.committed_message_id,false;
END
$function$;
-- <<< batch4HubLimitSql

-- >>> batch4FavouriteSql sha256=0fc63bbb40c652a3e4c753443c46380f2fcdf33433442510235f01d34e3202b8
CREATE OR REPLACE FUNCTION public.set_verse_favourite_v1(
  p_user_id bigint, p_verse_type text, p_verse_id bigint DEFAULT NULL,
  p_favourited boolean DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  doc jsonb; prefs jsonb; ids jsonb; keys jsonb; ordering jsonb;
  timestamps jsonb; token text; wanted boolean; existing boolean; eligible boolean;
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR coalesce(length(trim(p_verse_type)),0) = 0
     OR (p_verse_id IS NOT NULL AND p_verse_id <= 0) THEN
    RAISE EXCEPTION 'invalid_favourite' USING ERRCODE='22023';
  END IF;
  p_verse_type := lower(trim(p_verse_type));
  -- Lock preference writes for one user, across processes and browser tabs.
  INSERT INTO public.rora_main_settings(user_id,settings) VALUES(p_user_id,'{}')
    ON CONFLICT (user_id) DO NOTHING;
  SELECT settings INTO doc FROM public.rora_main_settings WHERE user_id=p_user_id FOR UPDATE;
  prefs := coalesce(doc->'verses','{}');
  ids := coalesce(prefs->'favouriteVerseIds','[]');
  keys := coalesce(prefs->'favouriteVerses','[]');
  ordering := coalesce(prefs->'favouriteVerseOrder','[]');
  timestamps := coalesce(prefs->'favouriteVerseTimestamps','{}');
  token := CASE WHEN p_verse_id IS NULL THEN p_verse_type ELSE 'verse:'||p_verse_id END;
  existing := CASE WHEN p_verse_id IS NULL THEN keys ? p_verse_type
    ELSE ids @> jsonb_build_array(p_verse_id) END;
  wanted := coalesce(p_favourited,NOT existing); -- legacy toggle remains compatible
  IF wanted THEN
    IF p_verse_id IS NOT NULL THEN
      SELECT EXISTS(SELECT 1 FROM public.verses v WHERE v.verse_id=p_verse_id AND v.status='active'
        AND (v.owner_user_id=p_user_id OR EXISTS(
          SELECT 1 FROM public.verse_memberships m JOIN public.verse_sub_accounts s ON s.id=m.subaccount_id
          WHERE m.verse_id=v.verse_id AND m.user_id=p_user_id AND m.status='active'
          AND s.user_id=p_user_id AND s.deactivated_at IS NULL AND s.purged_at IS NULL))) INTO eligible;
    ELSE
      SELECT EXISTS(SELECT 1 FROM public.verse_sub_accounts s
        JOIN public.verse_memberships m ON m.subaccount_id=s.id
        JOIN public.verses v ON v.verse_id=m.verse_id
        WHERE s.user_id=p_user_id AND m.user_id=p_user_id AND m.status='active'
        AND v.status='active' AND v.is_predefined=true AND lower(s.versetype)=p_verse_type
        AND s.deactivated_at IS NULL AND s.purged_at IS NULL) INTO eligible;
    END IF;
    IF NOT eligible THEN RAISE EXCEPTION 'favourite_not_eligible' USING ERRCODE='42501'; END IF;
  END IF;
  -- Numeric preferences never leak onto another instance of the same template.
  IF p_verse_id IS NULL THEN
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO keys FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(keys || CASE WHEN wanted THEN jsonb_build_array(p_verse_type) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_type)) q;
  ELSE
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO ids FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(ids || CASE WHEN wanted THEN jsonb_build_array(p_verse_id) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_id)) q;
  END IF;
  IF wanted AND NOT existing THEN
    ordering := jsonb_build_array(token) || ordering;
    timestamps := timestamps || jsonb_build_object(CASE WHEN p_verse_id IS NULL THEN 'predefined:'||p_verse_type ELSE token END, clock_timestamp());
  ELSIF NOT wanted THEN
    timestamps := timestamps - token - (CASE WHEN p_verse_id IS NULL THEN 'predefined:'||p_verse_type ELSE token END);
    SELECT coalesce(jsonb_agg(value ORDER BY n),'[]') INTO ordering
      FROM jsonb_array_elements(ordering) WITH ORDINALITY q(value,n) WHERE value<>to_jsonb(token);
  END IF;
  prefs := prefs || jsonb_build_object('favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering,'favouriteVerseTimestamps',timestamps);
  UPDATE public.rora_main_settings SET settings=jsonb_set(coalesce(doc,'{}'),'{verses}',prefs),updated_at=clock_timestamp()
    WHERE user_id=p_user_id;
  RETURN jsonb_build_object('favourited',wanted,'favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering,'favouriteVerseTimestamps',timestamps);
END $$;
REVOKE ALL ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) TO service_role;
-- <<< batch4FavouriteSql

-- >>> batch4ReportDuplicateSql sha256=affce10f8716d060da7ea1b8dce24f4d3fd541f4df3cbde946cb069780188bbd
CREATE UNIQUE INDEX IF NOT EXISTS content_reports_reporter_subject_uidx
ON public.content_reports (reporter_user_id, subject_type, subject_id)
WHERE reporter_user_id IS NOT NULL;
-- <<< batch4ReportDuplicateSql

COMMIT;
