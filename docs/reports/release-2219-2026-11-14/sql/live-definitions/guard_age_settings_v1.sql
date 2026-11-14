CREATE OR REPLACE FUNCTION public.guard_age_settings_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE protected boolean; baseline jsonb; p text; parts text[]; old_value jsonb; next_value jsonb;
BEGIN
 SELECT public.protective_age_v2(is_minor, birth_date) INTO protected FROM public.rora WHERE id=NEW.user_id;
 protected:=coalesce(protected,true);
 baseline:=public.protective_settings_v1(NEW.settings);
 FOREACH p IN ARRAY ARRAY['privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',
 'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning'] LOOP
  IF NOT protected AND p<>'privacy.linkedAccountsVisibility' THEN CONTINUE; END IF;
  parts:=string_to_array(p,'.');next_value:=NEW.settings #> parts;
  IF next_value IS NULL OR (TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value)) THEN
   IF parts[1]='privacy' THEN NEW.settings:=NEW.settings||jsonb_build_object('privacy',coalesce(NEW.settings->'privacy','{}')||jsonb_build_object(parts[2],baseline #> parts));
   ELSE NEW.settings:=NEW.settings||jsonb_build_object('verseSystem',coalesce(NEW.settings->'verseSystem','{}')||jsonb_build_object('data',coalesce(NEW.settings #> '{verseSystem,data}','{}')||jsonb_build_object(parts[3],false))); END IF;
  ELSIF next_value IS DISTINCT FROM (baseline #> parts) AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value) THEN
   IF TG_OP='UPDATE' AND next_value IS DISTINCT FROM (OLD.settings #> parts) THEN RAISE EXCEPTION 'privacy_choice_required' USING ERRCODE='42501'; END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $function$

