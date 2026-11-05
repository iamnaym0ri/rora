-- W18: additive, service-only call lifecycle. Sensitive: admission/termination serialization.
-- No backfill, no new tables, no change to legacy sessions or existing RLS/grants.
-- Apply before API. Rollback retains all metadata; see companion rollback.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.call_sessions IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.call_sessions
 ADD COLUMN IF NOT EXISTS lifecycle_version smallint,
 ADD COLUMN IF NOT EXISTS ringing_until timestamptz,
 ADD COLUMN IF NOT EXISTS unanswered_until timestamptz,
 ADD COLUMN IF NOT EXISTS answered_at timestamptz,
 ADD COLUMN IF NOT EXISTS end_reason text,
 ADD COLUMN IF NOT EXISTS create_operation_id uuid,
 ADD COLUMN IF NOT EXISTS provider_closed_at timestamptz,
 ADD COLUMN IF NOT EXISTS provider_cleanup_attempted_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS call_create_user_operation_v2 ON public.call_sessions(creator_user_id,create_operation_id) WHERE create_operation_id IS NOT NULL AND creator_user_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS call_create_sub_operation_v2 ON public.call_sessions(creator_subaccount_id,create_operation_id) WHERE create_operation_id IS NOT NULL AND creator_subaccount_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS call_unanswered_due_v2 ON public.call_sessions(unanswered_until,id) WHERE lifecycle_version=2 AND answered_at IS NULL AND status<>'ended';
CREATE INDEX IF NOT EXISTS call_cleanup_due_v2 ON public.call_sessions(id) WHERE lifecycle_version=2 AND status='ended' AND provider_closed_at IS NULL;
CREATE INDEX IF NOT EXISTS call_history_v2 ON public.call_sessions(scope,thread_id,verse_key,id DESC);

-- Every state transition takes the same session lock. Time is read AFTER the
-- lock: a waiter cannot answer using a stale transaction-start timestamp.
CREATE OR REPLACE FUNCTION public.transition_call_v2(p_session bigint,p_action text DEFAULT 'refresh',p_user bigint DEFAULT NULL,p_sub bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.call_sessions%ROWTYPE; p public.call_participants%ROWTYPE; t timestamptz; changed boolean:=false; ev text; reason text;
BEGIN
 SELECT * INTO s FROM public.call_sessions WHERE id=p_session FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('session',NULL); END IF;
 t:=clock_timestamp();
 IF s.lifecycle_version IS DISTINCT FROM 2 THEN RETURN jsonb_build_object('session',to_jsonb(s),'serverNow',t); END IF;
 IF p_action NOT IN ('refresh','join','end','leave','provider_end') THEN RAISE EXCEPTION 'invalid_call_action'; END IF;
 IF s.status<>'ended' AND s.answered_at IS NULL AND t>=s.unanswered_until THEN
   UPDATE public.call_sessions SET status='ended',ended_at=unanswered_until,end_reason='unanswered' WHERE id=s.id RETURNING * INTO s;
   ev:='session_unanswered_expired'; changed:=true;
 ELSIF s.status<>'ended' AND p_action='join' THEN
   IF (s.scope='main' AND (p_user IS NULL OR p_sub IS NOT NULL)) OR (s.scope='verse' AND (p_sub IS NULL OR p_user IS NOT NULL)) THEN RAISE EXCEPTION 'invalid_call_identity'; END IF;
   SELECT * INTO p FROM public.call_participants WHERE session_id=s.id AND
      (s.scope='main' AND user_id=p_user OR s.scope='verse' AND subaccount_id=p_sub)
      ORDER BY (left_at IS NULL) DESC,id DESC LIMIT 1;
   IF p.id IS NULL THEN
     INSERT INTO public.call_participants(session_id,user_id,subaccount_id,role,joined_at) VALUES(s.id,p_user,p_sub,'participant',t) RETURNING * INTO p;
     changed:=true;
   ELSIF p.left_at IS NOT NULL THEN
     UPDATE public.call_participants SET left_at=NULL,joined_at=t WHERE id=p.id RETURNING * INTO p;
     changed:=true;
   END IF;
   IF s.answered_at IS NULL AND (s.scope='main' AND p_user IS DISTINCT FROM s.creator_user_id OR s.scope='verse' AND p_sub IS DISTINCT FROM s.creator_subaccount_id) THEN
     UPDATE public.call_sessions SET answered_at=t,status='active' WHERE id=s.id RETURNING * INTO s;
     INSERT INTO public.call_events(session_id,event_type,payload,created_at) VALUES(s.id,'session_answered','{}',t);
   END IF;
   IF changed THEN INSERT INTO public.call_events(session_id,event_type,payload,created_at) VALUES(s.id,'participant_joined',jsonb_build_object('userId',p_user,'subaccountId',p_sub),t); END IF;
 ELSIF s.status<>'ended' AND p_action IN ('end','leave','provider_end') THEN
   IF p_action='leave' THEN
     UPDATE public.call_participants SET left_at=t WHERE session_id=s.id AND left_at IS NULL AND
       (s.scope='main' AND user_id=p_user OR s.scope='verse' AND subaccount_id=p_sub);
     IF FOUND THEN INSERT INTO public.call_events(session_id,event_type,payload,created_at) VALUES(s.id,'participant_left',jsonb_build_object('userId',p_user,'subaccountId',p_sub),t); END IF;
     IF NOT EXISTS(SELECT 1 FROM public.call_participants WHERE session_id=s.id AND left_at IS NULL) THEN reason:='no_participants'; END IF;
   ELSIF p_action='end' THEN reason:='hangup';
   -- A disconnected/never-answered room can finish during suspension. This
   -- does not shorten or restart the unanswered deadline.
   ELSIF s.answered_at IS NOT NULL THEN reason:='provider_finished'; END IF;
   IF reason IS NOT NULL THEN
     UPDATE public.call_sessions SET status='ended',ended_at=t,end_reason=reason WHERE id=s.id RETURNING * INTO s;
     ev:='session_ended'; changed:=true;
   END IF;
 END IF;
 IF s.status='ended' THEN
   UPDATE public.call_participants SET left_at=s.ended_at WHERE session_id=s.id AND left_at IS NULL;
   IF ev IS NOT NULL THEN INSERT INTO public.call_events(session_id,event_type,payload,created_at) VALUES(s.id,ev,jsonb_build_object('reason',s.end_reason),t); END IF;
 END IF;
 RETURN jsonb_build_object('session',to_jsonb(s),'participant',CASE WHEN p.id IS NULL THEN NULL ELSE to_jsonb(p) END,'changed',changed,'serverNow',t,
   'state',CASE WHEN s.status='ended' THEN 'ended' WHEN s.answered_at IS NOT NULL THEN 'answered' WHEN t<s.ringing_until THEN 'ringing' ELSE 'waiting' END);
END $$;

CREATE OR REPLACE FUNCTION public.create_call_v2(p_user bigint,p_sub bigint,p_scope text,p_verse text,p_thread text,p_operation uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.call_sessions%ROWTYPE; t timestamptz; r jsonb;
BEGIN
 IF p_scope NOT IN ('main','verse') OR p_thread IS NULL OR length(p_thread)=0 OR length(p_thread)>200
 OR (p_scope='main' AND (p_user IS NULL OR p_sub IS NOT NULL OR p_verse IS NOT NULL))
 OR (p_scope='verse' AND (p_user IS NOT NULL OR p_sub IS NULL OR p_verse IS NULL)) THEN RAISE EXCEPTION 'invalid_call_identity'; END IF;
 -- Actor lock also serializes operation-key reuse across different targets.
 PERFORM pg_advisory_xact_lock(hashtextextended('call-actor:'||p_scope||':'||coalesce(p_user,p_sub)::text,0));
 IF p_operation IS NOT NULL THEN
   SELECT * INTO s FROM public.call_sessions WHERE create_operation_id=p_operation AND
     (p_scope='main' AND creator_user_id=p_user OR p_scope='verse' AND creator_subaccount_id=p_sub);
   IF FOUND THEN
     IF s.scope IS DISTINCT FROM p_scope OR s.thread_id IS DISTINCT FROM p_thread OR s.verse_key IS DISTINCT FROM p_verse THEN
       RETURN jsonb_build_object('conflict',true);
     END IF;
     RETURN public.transition_call_v2(s.id)||jsonb_build_object('isExisting',true,'replayed',true);
   END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('call-thread:'||p_scope||':'||coalesce(p_verse,'')||':'||p_thread,0));
 SELECT * INTO s FROM public.call_sessions WHERE scope=p_scope AND thread_id=p_thread AND verse_key IS NOT DISTINCT FROM p_verse AND status IN ('waiting','active') ORDER BY id DESC LIMIT 1;
 IF FOUND THEN
   r:=public.transition_call_v2(s.id);
   IF r->'session'->>'status'<>'ended' THEN
     -- Only the original operation is a replay. A different key is not
     -- silently accepted then forgotten, which would allow a later duplicate.
     RETURN r||jsonb_build_object('isExisting',true,'activeConflict',p_operation IS NOT NULL);
   END IF;
 END IF;
 t:=clock_timestamp();
 INSERT INTO public.call_sessions(creator_user_id,creator_subaccount_id,scope,verse_key,thread_id,mode,status,provider,provider_room_id,created_at,lifecycle_version,ringing_until,unanswered_until,create_operation_id)
 VALUES(p_user,p_sub,p_scope,p_verse,p_thread,'vc','waiting','livekit','rora-call-'||gen_random_uuid()::text,t,2,t+interval '30 seconds',t+interval '90 seconds',coalesce(p_operation,gen_random_uuid())) RETURNING * INTO s;
 INSERT INTO public.call_participants(session_id,user_id,subaccount_id,role,joined_at) VALUES(s.id,p_user,p_sub,'host',t);
 INSERT INTO public.call_events(session_id,event_type,payload,created_at) VALUES(s.id,'session_created','{}',t);
 RETURN public.transition_call_v2(s.id)||jsonb_build_object('isExisting',false);
END $$;
-- Database time also drives background expiry, independent of API host clock.
-- Multiple workers skip locked sessions and share the same terminal fence.
CREATE OR REPLACE FUNCTION public.expire_unanswered_calls_v2()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s record; n integer:=0;
BEGIN
 FOR s IN SELECT id FROM public.call_sessions WHERE lifecycle_version=2 AND answered_at IS NULL
   AND status<>'ended' AND unanswered_until<=clock_timestamp()
   ORDER BY unanswered_until,id LIMIT 100 FOR UPDATE SKIP LOCKED
 LOOP PERFORM public.transition_call_v2(s.id); n:=n+1; END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.transition_call_v2(bigint,text,bigint,bigint),public.create_call_v2(bigint,bigint,text,text,text,uuid),public.expire_unanswered_calls_v2() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.transition_call_v2(bigint,text,bigint,bigint),public.create_call_v2(bigint,bigint,text,text,text,uuid),public.expire_unanswered_calls_v2() TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
