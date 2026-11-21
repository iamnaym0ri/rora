-- REFINEMENT List 01 S4, migration 67 verify, as the API's runtime identity (service_role), in a transaction that is
-- rolled back. Expect NOTICE migration_67_verify_ok. Reads only (the CHECK probe below is rolled back).
BEGIN;
SET LOCAL ROLE service_role;
DO $m67v$ DECLARE n bigint; BEGIN
  IF NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='dm_messages'
    AND column_name='provider_gif' AND data_type='jsonb' AND is_nullable='YES' AND column_default IS NULL) THEN
    RAISE EXCEPTION 'migration_67_verify: provider_gif is missing or has the wrong shape';
  END IF;
  -- The runtime identity reads the column (D-066); nothing has been written yet.
  SELECT count(*) INTO n FROM public.dm_messages WHERE provider_gif IS NOT NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'migration_67_verify: % rows already carry provider_gif', n; END IF;
END $m67v$;
ROLLBACK;
DO $m67v$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.dm_messages'::regclass AND conname='dm_messages_provider_gif_giphy' AND contype='c' AND convalidated) THEN
    RAISE EXCEPTION 'migration_67_verify: the GIPHY check is missing';
  END IF;
  -- The media-admission item function is unchanged: it never reads provider_gif.
  IF position('provider_gif' in pg_get_functiondef('public.media_safety_message_items_v1(text,jsonb)'::regprocedure)) > 0 THEN
    RAISE EXCEPTION 'migration_67_verify: the admission trigger reads provider_gif';
  END IF;
  RAISE NOTICE 'migration_67_verify_ok';
END $m67v$;
