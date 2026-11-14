CREATE OR REPLACE FUNCTION public.guard_optional_learning_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
END $function$

