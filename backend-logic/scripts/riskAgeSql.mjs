export const ageSql=`
CREATE TABLE public.privacy_choices(user_id bigint REFERENCES public.rora(id) ON DELETE CASCADE,path text,value jsonb NOT NULL,chosen_at timestamptz NOT NULL DEFAULT clock_timestamp(),source text NOT NULL,PRIMARY KEY(user_id,path));
ALTER TABLE public.privacy_choices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.privacy_choices FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.privacy_choices TO service_role;
CREATE FUNCTION public.protective_age_v1(b date) RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT b IS NULL OR b<date '1900-01-01' OR b>(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date OR
 extract(year FROM (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))-extract(year FROM b)
 -CASE WHEN to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC','MM-DD')<to_char(b,'MM-DD') THEN 1 ELSE 0 END <18
$$;
CREATE FUNCTION public.protective_settings_v1(doc jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT coalesce(doc,'{}')||jsonb_build_object('privacy',coalesce(doc->'privacy','{}')||jsonb_build_object(
 'profileVisibility',CASE WHEN doc #>> '{privacy,profileVisibility}'='private' THEN 'private' ELSE 'friends' END,
 'linkedAccountsVisibility','self','directMessagePolicy',CASE WHEN doc #>> '{privacy,directMessagePolicy}'='none' THEN 'none' ELSE 'friends' END,
 'friendRequestPolicy',CASE WHEN doc #>> '{privacy,friendRequestPolicy}'='none' THEN 'none' ELSE 'friends_of_friends' END),
 'verseSystem',coalesce(doc->'verseSystem','{}')||jsonb_build_object('data',coalesce(doc #> '{verseSystem,data}','{}')||
 '{"allowPersonalization":false,"allowTasteLearning":false,"allowCooccurrenceLearning":false}'::jsonb))
$$;
CREATE FUNCTION public.guard_age_settings_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE protected boolean; baseline jsonb; p text; parts text[]; old_value jsonb; next_value jsonb;
BEGIN
 SELECT public.protective_age_v1(birth_date) INTO protected FROM public.rora WHERE id=NEW.user_id;
 protected:=coalesce(protected,true);
 baseline:=public.protective_settings_v1(NEW.settings);
 FOREACH p IN ARRAY ARRAY['privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',
 'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning'] LOOP
  IF NOT protected AND p<>'privacy.linkedAccountsVisibility' THEN CONTINUE; END IF;
  parts:=string_to_array(p,'.');next_value:=NEW.settings #> parts;
  IF next_value IS NULL OR (TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value)) THEN
   -- Fill parent objects first; jsonb_set alone cannot create missing parents.
   IF parts[1]='privacy' THEN NEW.settings:=NEW.settings||jsonb_build_object('privacy',coalesce(NEW.settings->'privacy','{}')||jsonb_build_object(parts[2],baseline #> parts));
   ELSE NEW.settings:=NEW.settings||jsonb_build_object('verseSystem',coalesce(NEW.settings->'verseSystem','{}')||jsonb_build_object('data',coalesce(NEW.settings #> '{verseSystem,data}','{}')||jsonb_build_object(parts[3],false))); END IF;
  ELSIF next_value IS DISTINCT FROM (baseline #> parts) AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value) THEN
   IF TG_OP='UPDATE' AND next_value IS DISTINCT FROM (OLD.settings #> parts) THEN RAISE EXCEPTION 'privacy_choice_required' USING ERRCODE='42501'; END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER age_privacy_settings BEFORE INSERT OR UPDATE ON public.rora_main_settings FOR EACH ROW EXECUTE FUNCTION public.guard_age_settings_v1();
CREATE FUNCTION public.save_main_settings_choices_v1(p_user bigint,p_settings jsonb,p_expected timestamptz,p_choices text[] DEFAULT '{}')
RETURNS public.rora_main_settings LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.rora_main_settings; p text; parts text[];
BEGIN
 IF p_expected IS NULL THEN
  INSERT INTO public.rora_main_settings(user_id,settings,updated_at) VALUES(p_user,'{}',clock_timestamp()) ON CONFLICT DO NOTHING;
  SELECT * INTO r FROM public.rora_main_settings WHERE user_id=p_user FOR UPDATE;
  p_expected:=r.updated_at;
 END IF;
 SELECT * INTO r FROM public.rora_main_settings WHERE user_id=p_user FOR UPDATE;
 IF NOT FOUND OR r.updated_at IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'settings_changed_reload' USING ERRCODE='40001'; END IF;
 FOREACH p IN ARRAY p_choices LOOP
  IF p NOT IN ('privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',
   'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning') THEN CONTINUE; END IF;
  parts:=string_to_array(p,'.');
  IF p_settings #> parts IS NOT NULL AND p_settings #> parts IS DISTINCT FROM r.settings #> parts THEN
   INSERT INTO public.privacy_choices(user_id,path,value,source) VALUES(p_user,p,p_settings #> parts,'settings_explicit_v1')
    ON CONFLICT(user_id,path) DO UPDATE SET value=EXCLUDED.value,chosen_at=clock_timestamp(),source=EXCLUDED.source;
  END IF;
 END LOOP;
 UPDATE public.rora_main_settings SET settings=p_settings,updated_at=clock_timestamp() WHERE user_id=p_user RETURNING * INTO r;
 RETURN r;
END $$;
CREATE FUNCTION public.reapply_age_privacy_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF NEW.birth_date IS DISTINCT FROM OLD.birth_date AND public.protective_age_v1(NEW.birth_date) THEN
  DELETE FROM public.privacy_choices WHERE user_id=NEW.id;
  UPDATE public.rora_main_settings SET settings=public.protective_settings_v1(settings),updated_at=clock_timestamp() WHERE user_id=NEW.id;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER corrected_age_privacy AFTER UPDATE OF birth_date ON public.rora FOR EACH ROW EXECUTE FUNCTION public.reapply_age_privacy_v1();
-- No historical affirmative-choice evidence exists for these inherited fields.
-- Target only unsafe teen/unknown defaults; preserve already restrictive values.
DO $$ BEGIN
 IF (SELECT count(*) FROM public.rora_main_settings s JOIN public.rora u ON u.id=s.user_id WHERE public.protective_age_v1(u.birth_date))>1000 THEN RAISE EXCEPTION 'age_backfill_requires_batches'; END IF;
 UPDATE public.rora_main_settings s SET settings=public.protective_settings_v1(s.settings),updated_at=clock_timestamp()
 FROM public.rora u WHERE u.id=s.user_id AND public.protective_age_v1(u.birth_date) AND s.settings IS DISTINCT FROM public.protective_settings_v1(s.settings);
END $$;
REVOKE ALL ON FUNCTION public.protective_age_v1(date),public.protective_settings_v1(jsonb),public.guard_age_settings_v1(),public.reapply_age_privacy_v1(),public.save_main_settings_choices_v1(bigint,jsonb,timestamptz,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_main_settings_choices_v1(bigint,jsonb,timestamptz,text[]) TO service_role;
`;
