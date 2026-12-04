-- Read-only catalog capture, production data plane, 2026-12-04 (#2962). Function bodies only; no rows.
CREATE OR REPLACE FUNCTION public.apply_verse_learning_reset()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.apply_self_verse_learning_reset()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
;
CREATE TRIGGER apply_self_verse_learning_reset BEFORE UPDATE OF acc_settings ON public.verse_sub_accounts FOR EACH ROW EXECUTE FUNCTION apply_self_verse_learning_reset();
CREATE TRIGGER apply_verse_learning_reset BEFORE UPDATE ON public.verse_user_settings FOR EACH ROW EXECUTE FUNCTION apply_verse_learning_reset();
