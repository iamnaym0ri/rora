export const learningSql=`
CREATE TABLE public.learning_cleanup_state(user_id bigint PRIMARY KEY REFERENCES public.rora(id) ON DELETE CASCADE,
 erased_before timestamptz NOT NULL DEFAULT clock_timestamp(),pending boolean NOT NULL DEFAULT true,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),completed_at timestamptz,next_attempt_at timestamptz,
 attempts integer NOT NULL DEFAULT 0,first_failed_at timestamptz,error_code text);
ALTER TABLE public.learning_cleanup_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learning_cleanup_state FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.learning_cleanup_state TO service_role;
CREATE FUNCTION public.queue_learning_cleanup_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE p text; withdrawn boolean:=false;
BEGIN
 FOREACH p IN ARRAY ARRAY['allowPersonalization','allowTasteLearning','allowCooccurrenceLearning'] LOOP
  IF NEW.settings #>> ARRAY['verseSystem','data',p]='false'
   AND (TG_OP='INSERT' OR OLD.settings #>> ARRAY['verseSystem','data',p] IS DISTINCT FROM 'false') THEN withdrawn:=true; END IF;
 END LOOP;
 IF withdrawn THEN
  INSERT INTO public.learning_cleanup_state(user_id) VALUES(NEW.user_id) ON CONFLICT(user_id) DO UPDATE SET
   erased_before=clock_timestamp(),requested_at=clock_timestamp(),pending=true,next_attempt_at=NULL,completed_at=NULL,error_code=NULL;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER durable_learning_withdrawal AFTER INSERT OR UPDATE ON public.rora_main_settings FOR EACH ROW EXECUTE FUNCTION public.queue_learning_cleanup_v1();
CREATE FUNCTION public.guard_optional_learning_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE doc jsonb; state public.learning_cleanup_state; stamp timestamptz;
BEGIN
 SELECT settings INTO doc FROM public.rora_main_settings WHERE user_id=NEW.user_id FOR SHARE;
 SELECT * INTO state FROM public.learning_cleanup_state WHERE user_id=NEW.user_id;
 stamp:=coalesce((to_jsonb(NEW)->>'computed_at')::timestamptz,(to_jsonb(NEW)->>'updated_at')::timestamptz,(to_jsonb(NEW)->>'created_at')::timestamptz,(to_jsonb(NEW)->>'captured_at')::timestamptz);
 IF doc IS NULL OR doc #>> '{verseSystem,data,allowPersonalization}'='false' OR doc #>> '{verseSystem,data,allowTasteLearning}'='false'
 OR coalesce(state.pending,false) OR (state.erased_before IS NOT NULL AND (stamp IS NULL OR stamp<=state.erased_before)) THEN
  RAISE EXCEPTION 'optional_learning_disabled' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER optional_learning_guard BEFORE INSERT OR UPDATE ON public.verse_user_taste_profiles FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
CREATE TRIGGER optional_learning_guard BEFORE INSERT OR UPDATE ON public.verse_user_taste_checkpoints FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
CREATE TRIGGER optional_learning_guard BEFORE INSERT OR UPDATE ON public.verse_user_tag_weights FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
CREATE TRIGGER optional_learning_guard BEFORE INSERT OR UPDATE ON public.verse_user_verse_stats FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
CREATE TRIGGER optional_learning_guard BEFORE INSERT ON public.verse_hub_events FOR EACH ROW EXECUTE FUNCTION public.guard_optional_learning_v1();
CREATE FUNCTION public.run_learning_cleanup_v1(p_limit integer DEFAULT 20) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.learning_cleanup_state; done integer:=0;failed integer:=0;
BEGIN
 FOR r IN SELECT * FROM public.learning_cleanup_state WHERE pending AND coalesce(next_attempt_at,clock_timestamp())<=clock_timestamp()
  ORDER BY requested_at LIMIT least(greatest(p_limit,1),100) FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   DELETE FROM public.verse_user_taste_checkpoints WHERE user_id=r.user_id;
   DELETE FROM public.verse_user_taste_profiles WHERE user_id=r.user_id;
   DELETE FROM public.verse_user_tag_weights WHERE user_id=r.user_id;
   DELETE FROM public.verse_user_verse_stats WHERE user_id=r.user_id;
   DELETE FROM public.verse_hub_events WHERE user_id=r.user_id AND created_at<=r.erased_before;
   UPDATE public.learning_cleanup_state SET pending=false,completed_at=clock_timestamp(),attempts=attempts+1,error_code=NULL,first_failed_at=NULL WHERE user_id=r.user_id;
   done:=done+1;
  EXCEPTION WHEN OTHERS THEN
   UPDATE public.learning_cleanup_state SET attempts=attempts+1,error_code=SQLSTATE,first_failed_at=coalesce(first_failed_at,clock_timestamp()),next_attempt_at=clock_timestamp()+interval '1 minute' WHERE user_id=r.user_id;
   failed:=failed+1;
  END;
 END LOOP;
 RETURN jsonb_build_object('completed',done,'failed',failed);
END $$;
-- Queue pre-existing off preferences, including the preceding protective-default correction.
INSERT INTO public.learning_cleanup_state(user_id) SELECT user_id FROM public.rora_main_settings
 WHERE settings #>> '{verseSystem,data,allowPersonalization}'='false' OR settings #>> '{verseSystem,data,allowTasteLearning}'='false'
 ON CONFLICT DO NOTHING;
REVOKE ALL ON FUNCTION public.queue_learning_cleanup_v1(),public.guard_optional_learning_v1(),public.run_learning_cleanup_v1(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.run_learning_cleanup_v1(integer) TO service_role;
`;
