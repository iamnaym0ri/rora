-- Post-apply check for migration 53. Fails CLOSED. Part 1 reads the catalog only. Part 2 (runtime identity): AS
-- service_role, the API's own upsert, idle update and read of a fixture row, rolled back; AS anon and authenticated,
-- every read and write is refused.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE t regclass := to_regclass('public.verse_persona_presence');
BEGIN
  IF (t IS NOT NULL) IS NOT TRUE THEN RAISE EXCEPTION 'migration_53_verify_absent'; END IF;
  IF (SELECT string_agg(column_name || ':' || data_type || ':' || is_nullable, ',' ORDER BY ordinal_position)
        FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'verse_persona_presence')
     IS DISTINCT FROM 'subaccount_id:bigint:NO,state:text:NO,seen_at:timestamp with time zone:NO,last_active_at:timestamp with time zone:YES' THEN
    RAISE EXCEPTION 'migration_53_verify_columns';
  END IF;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = t AND conname = 'verse_persona_presence_state')
       IS DISTINCT FROM $c$CHECK ((state = ANY (ARRAY['active'::text, 'idle'::text])))$c$ THEN
    RAISE EXCEPTION 'migration_53_verify_state_check';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = t AND contype = 'f' AND confrelid = 'public.verse_sub_accounts'::regclass AND confdeltype = 'c') THEN
    RAISE EXCEPTION 'migration_53_verify_cascade';
  END IF;
  IF (SELECT relrowsecurity FROM pg_class WHERE oid = t) IS NOT TRUE
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'verse_persona_presence') THEN
    RAISE EXCEPTION 'migration_53_verify_rls';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'verse_persona_presence'
               AND grantee IN ('anon', 'authenticated', 'PUBLIC')) THEN
    RAISE EXCEPTION 'migration_53_verify_public_grants';
  END IF;
  IF (SELECT string_agg(privilege_type, ',' ORDER BY privilege_type) FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND table_name = 'verse_persona_presence' AND grantee = 'service_role')
     IS DISTINCT FROM 'DELETE,INSERT,SELECT,UPDATE' THEN
    RAISE EXCEPTION 'migration_53_verify_service_grants';
  END IF;
END $$;
COMMIT;
BEGIN;
DO $$
DECLARE persona bigint; got record; refused int := 0;
BEGIN
  SELECT id INTO persona FROM public.verse_sub_accounts ORDER BY id LIMIT 1;
  IF persona IS NULL THEN RAISE EXCEPTION 'migration_53_verify_no_persona'; END IF;
  SET LOCAL ROLE service_role;
  INSERT INTO public.verse_persona_presence (subaccount_id, state, seen_at, last_active_at) VALUES (persona, 'active', now(), now())
    ON CONFLICT (subaccount_id) DO UPDATE SET state = excluded.state, seen_at = excluded.seen_at, last_active_at = excluded.last_active_at;
  INSERT INTO public.verse_persona_presence (subaccount_id, state, seen_at) VALUES (persona, 'idle', now())
    ON CONFLICT (subaccount_id) DO UPDATE SET state = excluded.state, seen_at = excluded.seen_at;
  SELECT state, last_active_at IS NOT NULL AS kept INTO got FROM public.verse_persona_presence WHERE subaccount_id = persona;
  IF got.state IS DISTINCT FROM 'idle' OR got.kept IS NOT TRUE THEN RAISE EXCEPTION 'migration_53_verify_service_role_write'; END IF;
  RESET ROLE;
  BEGIN SET LOCAL ROLE anon; PERFORM 1 FROM public.verse_persona_presence LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN refused := refused + 1; END;
  RESET ROLE;
  BEGIN SET LOCAL ROLE authenticated; PERFORM 1 FROM public.verse_persona_presence LIMIT 1; EXCEPTION WHEN insufficient_privilege THEN refused := refused + 1; END;
  RESET ROLE;
  BEGIN SET LOCAL ROLE authenticated; INSERT INTO public.verse_persona_presence (subaccount_id, state) VALUES (persona, 'active'); EXCEPTION WHEN insufficient_privilege THEN refused := refused + 1; END;
  RESET ROLE;
  IF refused <> 3 THEN RAISE EXCEPTION 'migration_53_verify_public_refusal %', refused; END IF;
  RAISE NOTICE 'migration_53_verify_ok';
END $$;
ROLLBACK;
