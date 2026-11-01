-- Rollback of PLATFORM-SWEEP 13 (data-preserving): refuses while any controls or
-- usage row exists (end the links first: ending removes both); otherwise drops
-- the two cleanup triggers, the functions and the three tables. Migration 12 stays.
-- The teen settings documents and privacy choice records the functions wrote stay as
-- they are (a rollback rewrites no row). save_main_settings_choices_v1 returns to its
-- reviewed live text (md5 f4f6a57fe07e9f20b8e0bfd521b455f0, read 30 Oct); grants are kept.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
-- PS-SEC-DB-063 lock-first: begin
-- Every table the guard below reads is locked ACCESS EXCLUSIVE first and held until COMMIT, so a write
-- still in flight must finish before the guard reads (it then sees the row and refuses), or the lock is
-- not obtained within lock_timeout and nothing changes. READ COMMITTED (forced above) gives the guard a
-- fresh snapshot after the locks are held. A table that is absent is skipped, as the guard skips it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.parent_link_controls', 'public.account_usage_days', 'public.account_usage_sessions'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
DO $$
BEGIN
  IF (to_regclass('public.parent_link_controls') IS NOT NULL AND EXISTS (SELECT 1 FROM public.parent_link_controls))
     OR (to_regclass('public.account_usage_days') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_usage_days))
     OR (to_regclass('public.account_usage_sessions') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_usage_sessions)) THEN
    RAISE EXCEPTION 'parent controls or usage rows exist: end the links before rolling back';
  END IF;
  IF to_regclass('public.parent_links') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS parent_link_closed_cleanup ON public.parent_links';
    EXECUTE 'DROP TRIGGER IF EXISTS parent_link_purged_cleanup ON public.parent_links';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.parent_link_closed_cleanup_v1();
DROP FUNCTION IF EXISTS public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.record_usage_beat_v1(bigint, uuid, text);
DROP FUNCTION IF EXISTS public.parent_link_usage_retention_v1();
DROP FUNCTION IF EXISTS public.parent_link_delete_usage_v1(bigint, uuid);
DROP FUNCTION IF EXISTS public.parent_link_delete_data_v1(bigint, uuid, text, uuid, text[]);
DROP FUNCTION IF EXISTS public.parent_link_operation_v1(bigint, uuid);
DROP FUNCTION IF EXISTS public.parent_link_release_v1(uuid, bigint, boolean);
DROP FUNCTION IF EXISTS public.parent_link_settings_write_v1(bigint, jsonb, jsonb, text[], boolean);
CREATE OR REPLACE FUNCTION public.save_main_settings_choices_v1(p_user bigint, p_settings jsonb, p_expected timestamp with time zone, p_choices text[] DEFAULT '{}'::text[])
 RETURNS rora_main_settings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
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
  IF p_settings #> parts IS NOT NULL THEN
   INSERT INTO public.privacy_choices(user_id,path,value,source) VALUES(p_user,p,p_settings #> parts,'settings_explicit_v1')
    ON CONFLICT(user_id,path) DO UPDATE SET value=EXCLUDED.value,chosen_at=clock_timestamp(),source=EXCLUDED.source;
  END IF;
 END LOOP;
 IF 'privacy.linkedAccountsVisibility'=ANY(p_choices) THEN
  UPDATE public.user_connectors SET metadata=jsonb_set(coalesce(metadata,'{}'),'{importAudience}',p_settings #> '{privacy,linkedAccountsVisibility}')
   WHERE user_id=p_user AND connector_type='social' AND connector_key='discord';
 END IF;
 UPDATE public.rora_main_settings SET settings=p_settings,updated_at=clock_timestamp() WHERE user_id=p_user RETURNING * INTO r;
 RETURN r;
END $function$;
DROP TABLE IF EXISTS public.account_usage_sessions;
DROP TABLE IF EXISTS public.account_usage_days;
DROP TABLE IF EXISTS public.parent_link_controls;
COMMIT;
