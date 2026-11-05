-- PS-FUNC-IOS-722. Sensitive: durable create identity/retention and service-only
-- authority. Additive; no backfill. Apply after 39, before the new API.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS public.verse_text_post_operations (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  operation_id uuid NOT NULL,
  persona_id bigint NOT NULL CHECK(persona_id>0),
  verse_type text NOT NULL CHECK(length(verse_type) BETWEEN 1 AND 100),
  verse_id text,
  request_hash text NOT NULL CHECK(length(request_hash) BETWEEN 1 AND 256),
  state text NOT NULL CHECK(state IN ('committed','refused')),
  post_id bigint,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(user_id,operation_id),
  CHECK(user_id>0),
  CHECK((state='committed' AND post_id IS NOT NULL) OR (state='refused' AND post_id IS NULL))
);
COMMENT ON TABLE public.verse_text_post_operations IS
  'Text-create identifiers/HMAC only; 30-day recovery, identity fence until account erasure. No post FK: post deletion must not reopen a key.';
ALTER TABLE public.verse_text_post_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.verse_text_post_operations FROM PUBLIC,anon,authenticated;
GRANT SELECT,DELETE ON public.verse_text_post_operations TO service_role;

CREATE OR REPLACE FUNCTION public.commit_verse_text_post_v1(
 p_user bigint,p_operation uuid,p_persona bigint,p_verse_type text,p_verse_id text,p_request_hash text,p_post jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.verse_text_post_operations%ROWTYPE; p public.rora_posts%ROWTYPE;
BEGIN
 IF p_user IS NULL OR p_user<=0 OR p_operation IS NULL OR p_persona IS NULL OR p_persona<=0
   OR p_verse_type IS NULL OR length(p_verse_type) NOT BETWEEN 1 AND 100
   OR p_request_hash IS NULL OR length(p_request_hash) NOT BETWEEN 1 AND 256
 THEN RAISE EXCEPTION 'invalid_operation_identity'; END IF;
 -- One lock for every outcome of this account/key, including different targets.
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-text-post:'||p_user||':'||p_operation,0));
 SELECT * INTO r FROM public.verse_text_post_operations WHERE user_id=p_user AND operation_id=p_operation;
 IF FOUND THEN
   IF r.persona_id<>p_persona OR r.verse_type<>p_verse_type OR r.verse_id IS DISTINCT FROM p_verse_id
     OR r.request_hash<>p_request_hash THEN RAISE EXCEPTION 'text_post_operation_conflict'; END IF;
   IF r.created_at+interval '30 days'<=clock_timestamp() THEN RETURN jsonb_build_object('state','expired','replayed',true); END IF;
   SELECT * INTO p FROM public.rora_posts WHERE id=r.post_id;
   RETURN jsonb_build_object('state',r.state,'replayed',true,'post',CASE WHEN p.id IS NULL THEN NULL ELSE to_jsonb(p) END);
 END IF;
 -- A refusal reserves the identity too. Payload is server-derived after all
 -- existing validation/publication gates; this RPC is never granted to clients.
 IF p_post IS NULL THEN
   INSERT INTO public.verse_text_post_operations(user_id,operation_id,persona_id,verse_type,verse_id,request_hash,state)
     VALUES(p_user,p_operation,p_persona,p_verse_type,p_verse_id,p_request_hash,'refused');
   RETURN jsonb_build_object('state','refused','replayed',false);
 END IF;
 IF jsonb_typeof(p_post)<>'object' OR p_post->'media' IS DISTINCT FROM '[]'::jsonb
   OR p_post->>'user_id' IS DISTINCT FROM p_user::text
   OR p_post->>'verse_subaccount_id' IS DISTINCT FROM p_persona::text
   OR p_post->>'verse_type' IS DISTINCT FROM p_verse_type
   OR p_post->>'verse_id' IS DISTINCT FROM coalesce(p_verse_id,p_verse_type)
   OR p_post->>'scope' IS DISTINCT FROM 'verse' OR p_post->>'post_type' IS DISTINCT FROM 'post'
 THEN RAISE EXCEPTION 'invalid_text_post_payload'; END IF;
 -- Explicit columns preserve defaults and ALL existing post triggers (account,
 -- moderation, media authority). Identity is not put in ordinary post reads.
 INSERT INTO public.rora_posts(user_id,verse_subaccount_id,scope,verse_type,verse_id,post_type,
   text_content,media,hashtags,visibility,metadata,content_family,layout_family,focus_mode,composition_mode,video_duration_class)
 VALUES(p_user,p_persona,'verse',p_verse_type,coalesce(p_verse_id,p_verse_type),'post',
   p_post->>'text_content','[]',ARRAY(SELECT jsonb_array_elements_text(p_post->'hashtags')),
   p_post->>'visibility',p_post->'metadata',p_post->>'content_family',p_post->>'layout_family',
   p_post->>'focus_mode',p_post->>'composition_mode',p_post->>'video_duration_class') RETURNING * INTO p;
 INSERT INTO public.verse_text_post_operations(user_id,operation_id,persona_id,verse_type,verse_id,request_hash,state,post_id)
   VALUES(p_user,p_operation,p_persona,p_verse_type,p_verse_id,p_request_hash,'committed',p.id);
 RETURN jsonb_build_object('state','committed','replayed',false,'post',to_jsonb(p));
END $$;
REVOKE ALL ON FUNCTION public.commit_verse_text_post_v1(bigint,uuid,bigint,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_verse_text_post_v1(bigint,uuid,bigint,text,text,text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
