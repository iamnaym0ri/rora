-- Release 2.2.19k, migration 61 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_61_verify_ok. Nothing persists: on one live published Verse whose owner has no pin, it
-- pins, re-pins, refuses a stranger, unpins twice, then pins again and archives the publication to see the pin drop.
-- The only live write is that publication's status, rolled back with the rest. Without such a Verse it checks the
-- catalog and the refusals only.
BEGIN;
SET LOCAL ROLE service_role;
DO $m61v$
DECLARE
  cand record;
  r jsonb;
  refused boolean;
BEGIN
  IF to_regclass('public.profile_verse_pins') IS NULL THEN RAISE EXCEPTION 'migration_61_verify: no pins table'; END IF;
  IF (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.profile_verse_pins'::regclass) IS NOT TRUE
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profile_verse_pins') THEN
    RAISE EXCEPTION 'migration_61_verify: RLS';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname = 'profile_verse_pin_drop'
        AND tgrelid IN ('public.verses'::regclass, 'public.profile_verse_publications'::regclass)) <> 2
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgname = 'profile_verse_pin_guard' AND tgrelid = 'public.profile_verse_pins'::regclass)
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.profile_verse_pins'::regclass AND contype = 'f'
                      AND confrelid = 'public.profile_verse_publications'::regclass AND confdeltype = 'c') THEN
    RAISE EXCEPTION 'migration_61_verify: triggers or cascade';
  END IF;
  -- The runtime role cannot write a pin around the function.
  refused := false;
  BEGIN INSERT INTO public.profile_verse_pins (verse_id) VALUES (-1); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_61_verify: service_role wrote a pin directly'; END IF;
  -- An unknown Verse is not published.
  r := public.pin_profile_verse_v1(-1, -1);
  IF r->>'code' IS DISTINCT FROM 'NOT_PUBLISHED' OR (r->>'ok')::boolean THEN RAISE EXCEPTION 'migration_61_verify: unknown Verse %', r; END IF;

  SELECT p.verse_id, p.owner_user_id INTO cand
    FROM public.profile_verse_publications p JOIN public.verses v ON v.verse_id = p.verse_id
   WHERE p.status = 'published' AND v.status = 'active' AND coalesce(v.is_predefined, false) = false AND v.owner_user_id = p.owner_user_id
     AND NOT EXISTS (SELECT 1 FROM public.profile_verse_pins k JOIN public.profile_verse_publications q ON q.verse_id = k.verse_id
                      WHERE q.owner_user_id = p.owner_user_id)
   ORDER BY p.verse_id LIMIT 1;
  IF FOUND THEN
    r := public.pin_profile_verse_v1(cand.owner_user_id, cand.verse_id);
    IF NOT (r->>'ok')::boolean OR NOT (r->>'changed')::boolean OR r->'pins' <> jsonb_build_array(cand.verse_id) THEN
      RAISE EXCEPTION 'migration_61_verify: pin %', r;
    END IF;
    r := public.pin_profile_verse_v1(cand.owner_user_id, cand.verse_id);
    IF NOT (r->>'ok')::boolean OR (r->>'changed')::boolean THEN RAISE EXCEPTION 'migration_61_verify: re-pin %', r; END IF;
    r := public.pin_profile_verse_v1(-1, cand.verse_id);
    IF r->>'code' IS DISTINCT FROM 'NOT_OWNER' THEN RAISE EXCEPTION 'migration_61_verify: stranger %', r; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.profile_verse_pins_v1(cand.owner_user_id) x WHERE x.verse_id = cand.verse_id) THEN
      RAISE EXCEPTION 'migration_61_verify: the pin does not read back';
    END IF;
    r := public.unpin_profile_verse_v1(cand.owner_user_id, cand.verse_id);
    IF NOT (r->>'changed')::boolean OR r->'pins' <> '[]'::jsonb THEN RAISE EXCEPTION 'migration_61_verify: unpin %', r; END IF;
    r := public.unpin_profile_verse_v1(cand.owner_user_id, cand.verse_id);
    IF NOT (r->>'ok')::boolean OR (r->>'changed')::boolean THEN RAISE EXCEPTION 'migration_61_verify: unpin again %', r; END IF;
    PERFORM public.pin_profile_verse_v1(cand.owner_user_id, cand.verse_id);
    UPDATE public.profile_verse_publications SET status = 'archived' WHERE verse_id = cand.verse_id;
    IF EXISTS (SELECT 1 FROM public.profile_verse_pins WHERE verse_id = cand.verse_id) THEN
      RAISE EXCEPTION 'migration_61_verify: archiving the publication kept the pin';
    END IF;
  END IF;
END $m61v$;
ROLLBACK;
DO $m61v$
DECLARE
  fn text;
  priv text;
BEGIN
  FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
    IF has_table_privilege('anon', 'public.profile_verse_pins', priv) OR has_table_privilege('authenticated', 'public.profile_verse_pins', priv) THEN
      RAISE EXCEPTION 'migration_61_verify: a client role holds % on the pins', priv;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.pin_profile_verse_v1(bigint,integer)', 'public.unpin_profile_verse_v1(bigint,integer)', 'public.profile_verse_pins_v1(bigint)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'migration_61_verify: a client role can call %', fn;
    END IF;
  END LOOP;
  RAISE NOTICE 'migration_61_verify_ok';
END $m61v$;
