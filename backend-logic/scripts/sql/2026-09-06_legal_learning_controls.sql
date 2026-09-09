BEGIN;
CREATE OR REPLACE FUNCTION public.account_learning_allowed(p_user_id bigint,p_verse_type text DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT NOT account_is_hidden(p_user_id)
 AND NOT EXISTS(SELECT 1 FROM rora_main_settings WHERE user_id=p_user_id AND
   (settings #>> '{verseSystem,data,allowPersonalization}'='false' OR settings #>> '{verseSystem,data,allowTasteLearning}'='false'))
 AND NOT EXISTS(SELECT 1 FROM verse_user_settings WHERE user_id=p_user_id AND (p_verse_type IS NULL OR verse_type=p_verse_type)
   AND settings #>> '{taste,tracking}'='false')
 AND NOT EXISTS(SELECT 1 FROM verse_sub_accounts WHERE user_id=p_user_id AND acc_settings #>> '{verse_settings,taste,tracking}'='false')
 AND EXISTS(SELECT 1 FROM rora WHERE id=p_user_id);
$$;
CREATE OR REPLACE FUNCTION public.guard_learning_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint; vtype text; j jsonb:=to_jsonb(NEW); settings_value jsonb;
BEGIN
 vtype:=coalesce(j->>'verse_type',j->>'verse_key');
 IF TG_ARGV[0]='persona' THEN SELECT user_id INTO uid FROM verse_sub_accounts WHERE id=(j->>TG_ARGV[1])::bigint;
 ELSE uid:=(j->>TG_ARGV[1])::bigint; END IF;
 PERFORM 1 FROM rora WHERE id=uid FOR KEY SHARE;
 IF NOT account_learning_allowed(uid,vtype) THEN RETURN NULL; END IF;
 IF TG_TABLE_NAME='verse_search_history' OR j->>'event_type'='search_submit' THEN
  SELECT settings INTO settings_value FROM verse_user_settings WHERE user_id=uid AND verse_type=vtype;
  IF settings_value #>> '{discovery,saveSearchHistory}'='false' THEN RETURN NULL; END IF;
 END IF;
 RETURN NEW;
END;
$$;
DO $$ DECLARE spec text[];
BEGIN
 FOREACH spec SLICE 1 IN ARRAY ARRAY[
 ['self_verse_signal_events','user','viewer_user_id'],['self_verse_interest_profiles','user','viewer_user_id'],
 ['verse_tracker_snapshots','persona','subaccount_id'],['verse_feed_events','persona','subaccount_id'],['verse_feed_user_profiles','persona','subaccount_id'],
 ['verse_search_history','persona','sub_acc_id'],['verse_user_taste_profiles','user','user_id'],
 ['verse_user_taste_checkpoints','user','user_id'],['verse_user_tag_weights','user','user_id'],
 ['verse_user_verse_stats','user','user_id'],['verse_hub_events','user','user_id']]
 LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS guard_learning_write ON public.%I',spec[1]);
  EXECUTE format('CREATE TRIGGER guard_learning_write BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_learning_write(%L,%L)',spec[1],spec[2],spec[3]);
 END LOOP;
END;
$$;
-- Reset is a deletion of history and its derivative profiles, not only a date
-- on a display. Pause learning during reset so delayed work cannot restore it.
CREATE OR REPLACE FUNCTION public.apply_verse_learning_reset()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE subs bigint[];
BEGIN
 -- MVP containment: old work has no generation token. Preserve the reset
 -- boundary even if a client clears settings or tries to resume immediately.
 IF OLD.settings #>> '{taste,resetAt}' IS NOT NULL THEN
  NEW.settings:=jsonb_set(coalesce(NEW.settings,'{}'),'{taste}',coalesce(NEW.settings->'taste','{}')||jsonb_build_object('tracking',false,'resetAt',OLD.settings #>> '{taste,resetAt}'));
  RETURN NEW;
 END IF;
 IF NEW.settings #>> '{taste,resetAt}' IS DISTINCT FROM OLD.settings #>> '{taste,resetAt}'
    AND NEW.settings #>> '{taste,resetAt}' IS NOT NULL THEN
  PERFORM 1 FROM rora WHERE id=NEW.user_id FOR UPDATE;
  SELECT coalesce(array_agg(id),'{}') INTO subs FROM verse_sub_accounts WHERE user_id=NEW.user_id AND versetype=NEW.verse_type;
  NEW.settings:=jsonb_set(NEW.settings,'{taste}',coalesce(NEW.settings->'taste','{}')||jsonb_build_object('tracking',false,'resetAt',clock_timestamp()));
  DELETE FROM verse_tracker_snapshots WHERE subaccount_id=ANY(subs);
  UPDATE verse_sub_accounts SET acc_settings=coalesce(acc_settings,'{}')-ARRAY['aesthetic_tracker','aestheticTracker','aesthetic_tracker_history','aestheticTrackerHistory'] WHERE id=ANY(subs);
  DELETE FROM verse_feed_events WHERE subaccount_id=ANY(subs);
  DELETE FROM verse_feed_user_profiles WHERE subaccount_id=ANY(subs);
  DELETE FROM verse_search_history WHERE sub_acc_id=ANY(subs);
  DELETE FROM verse_user_taste_profiles WHERE user_id=NEW.user_id;
  DELETE FROM verse_user_taste_checkpoints WHERE user_id=NEW.user_id;
  DELETE FROM verse_user_tag_weights WHERE user_id=NEW.user_id;
  DELETE FROM verse_user_verse_stats WHERE user_id=NEW.user_id;
  DELETE FROM verse_hub_events WHERE user_id=NEW.user_id;
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS apply_verse_learning_reset ON public.verse_user_settings;
CREATE TRIGGER apply_verse_learning_reset BEFORE UPDATE ON public.verse_user_settings FOR EACH ROW EXECUTE FUNCTION public.apply_verse_learning_reset();
REVOKE ALL ON FUNCTION public.account_learning_allowed(bigint,text),public.guard_learning_write(),public.apply_verse_learning_reset() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.account_learning_allowed(bigint,text) TO service_role;
-- Self-Verse settings live on the persona, not verse_user_settings.
CREATE OR REPLACE FUNCTION public.apply_self_verse_learning_reset()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF OLD.acc_settings #>> '{verse_settings,taste,resetAt}' IS NOT NULL THEN
  NEW.acc_settings:=jsonb_set(coalesce(NEW.acc_settings,'{}'),'{verse_settings}',
   coalesce(NEW.acc_settings->'verse_settings','{}')||jsonb_build_object('taste',
    coalesce(NEW.acc_settings #> '{verse_settings,taste}','{}')||jsonb_build_object('tracking',false,'resetAt',OLD.acc_settings #>> '{verse_settings,taste,resetAt}')));
 END IF;
 IF NEW.acc_settings #>> '{verse_settings,taste,resetAt}' IS DISTINCT FROM OLD.acc_settings #>> '{verse_settings,taste,resetAt}'
 AND NEW.acc_settings #>> '{verse_settings,taste,resetAt}' IS NOT NULL THEN
  PERFORM 1 FROM rora WHERE id=NEW.user_id FOR UPDATE;
  NEW.acc_settings:=jsonb_set(NEW.acc_settings,'{verse_settings,taste}',coalesce(NEW.acc_settings #> '{verse_settings,taste}','{}')||jsonb_build_object('tracking',false,'resetAt',clock_timestamp()));
  NEW.acc_settings:=NEW.acc_settings-ARRAY['aesthetic_tracker','aestheticTracker','aesthetic_tracker_history','aestheticTrackerHistory'];
  DELETE FROM self_verse_signal_events WHERE viewer_subaccount_id=NEW.id;
  DELETE FROM self_verse_interest_profiles WHERE viewer_subaccount_id=NEW.id;
  DELETE FROM verse_feed_events WHERE subaccount_id=NEW.id;
  DELETE FROM verse_feed_user_profiles WHERE subaccount_id=NEW.id;
  DELETE FROM verse_tracker_snapshots WHERE subaccount_id=NEW.id;
  DELETE FROM verse_search_history WHERE sub_acc_id=NEW.id;
 END IF;
 -- The tracker also had an acc_settings cache. A late worker cannot replace
 -- that cleared history while either reset boundary is held.
 IF NEW.acc_settings #>> '{verse_settings,taste,resetAt}' IS NOT NULL
 OR EXISTS(SELECT 1 FROM verse_user_settings WHERE user_id=NEW.user_id AND verse_type=NEW.versetype AND settings #>> '{taste,resetAt}' IS NOT NULL) THEN
  NEW.acc_settings:=coalesce(NEW.acc_settings,'{}')-ARRAY['aesthetic_tracker','aestheticTracker','aesthetic_tracker_history','aestheticTrackerHistory'];
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS apply_self_verse_learning_reset ON public.verse_sub_accounts;
CREATE TRIGGER apply_self_verse_learning_reset BEFORE UPDATE OF acc_settings ON verse_sub_accounts FOR EACH ROW EXECUTE FUNCTION apply_self_verse_learning_reset();
REVOKE ALL ON FUNCTION public.apply_self_verse_learning_reset() FROM PUBLIC,anon,authenticated;
COMMIT;
