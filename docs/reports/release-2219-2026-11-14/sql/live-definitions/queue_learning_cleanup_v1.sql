CREATE OR REPLACE FUNCTION public.queue_learning_cleanup_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
END $function$

