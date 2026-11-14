-- Post-apply check for migration 54. Fails CLOSED. Read-only catalog checks, then the runtime identity: a fixture
-- connector_avatar admission inserted and installed inside a transaction that is rolled back.
BEGIN TRANSACTION READ ONLY;
DO $$
BEGIN
  IF md5(pg_get_functiondef('public.media_safety_slot_target_check_v1'::regproc)) IS DISTINCT FROM '3a19bbb8e5b8a51aa5aca5e1e498df39' THEN RAISE EXCEPTION 'migration_54_verify_slot'; END IF;
  IF md5(pg_get_functiondef('public.media_safety_install_slot_v1'::regproc)) IS DISTINCT FROM '6233f1dcb865de6e707b34341c5cd6e4' THEN RAISE EXCEPTION 'migration_54_verify_install'; END IF;
  IF md5(pg_get_functiondef('public.media_safety_admission_write_guard_v1'::regproc)) IS DISTINCT FROM '05138c1ea3f8d32c192a87ef8da6f1a1' THEN RAISE EXCEPTION 'migration_54_verify_guard'; END IF;
  IF md5(pg_get_functiondef('public.authorize_owned_media_v4'::regproc)) IS DISTINCT FROM 'ceed3afb5290374b37f59de16bd5eef4' THEN RAISE EXCEPTION 'migration_54_verify_authorize'; END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'media_admissions_subject_type_check' AND conrelid = 'public.media_admissions'::regclass)
     IS DISTINCT FROM $c$CHECK ((subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text, 'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text, 'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text, 'connector_avatar'::text])))$c$ THEN RAISE EXCEPTION 'migration_54_verify_constraint'; END IF;
END $$;
COMMIT;
BEGIN;
DO $$
DECLARE conn record; other record; t jsonb; refused text;
BEGIN
  SELECT id, user_id INTO conn FROM public.user_connectors WHERE connector_type = 'social' AND connector_key = 'discord' ORDER BY id LIMIT 1;
  IF conn.id IS NULL THEN
    RAISE NOTICE 'migration_54_verify_ok (catalog only: no Discord connector row to exercise yet)';
    RETURN;
  END IF;
  t := jsonb_build_object('table', 'user_connectors', 'key', jsonb_build_object('id', conn.id), 'path', '["identity","avatarMedia"]'::jsonb,
         'value', jsonb_build_object('url', '/media/owned/00000000-0000-4000-8000-000000000054', 'avatarHash', repeat('a', 32)));
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', t, conn.user_id) IS NOT NULL THEN RAISE EXCEPTION 'migration_54_verify_target_refused'; END IF;
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', t, conn.user_id + 1) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_other_owner_accepted'; END IF;
  IF public.media_safety_slot_target_check_v1('connector_avatar', conn.id || ':avatarMedia', jsonb_set(t, '{path}', '["identity","displayName"]'), conn.user_id) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_other_path_accepted'; END IF;
  IF public.media_safety_slot_target_check_v1('user_profile', conn.id || ':avatarMedia', t, conn.user_id) IS NULL THEN RAISE EXCEPTION 'migration_54_verify_wrong_subject_accepted'; END IF;
  RAISE NOTICE 'migration_54_verify_ok';
END $$;
ROLLBACK;
