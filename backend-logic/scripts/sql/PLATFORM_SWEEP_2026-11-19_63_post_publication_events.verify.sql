-- Release 2.2.19k, migration 63 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_63_verify_ok. No live row is written, leased or changed: the mapping is checked on
-- literals, complete is called with an owner no row carries and an empty id list, and the outbox is only read.
BEGIN;
SET LOCAL ROLE service_role;
DO $m63v$ DECLARE refused boolean; n integer; BEGIN
  IF to_regclass('public.post_publication_events') IS NULL THEN RAISE EXCEPTION 'migration_63_verify: no outbox'; END IF;
  -- The mapping, on every combination the CHECK constraints allow plus "no row".
  IF public.post_publication_state_v1(NULL, NULL) <> 'published'
     OR public.post_publication_state_v1('visible', 'clean') <> 'published'
     OR public.post_publication_state_v1('visible', 'flagged') <> 'published'
     OR public.post_publication_state_v1('visible', 'actioned') <> 'published'
     OR public.post_publication_state_v1('visible', 'pending_review') <> 'held'
     OR public.post_publication_state_v1('soft_hidden', 'pending_review') <> 'held'
     OR public.post_publication_state_v1('soft_hidden', 'clean') <> 'held'
     OR public.post_publication_state_v1('quarantined', 'pending_review') <> 'held'
     OR public.post_publication_state_v1('quarantined', 'actioned') <> 'held'
     OR public.post_publication_state_v1('removed', 'actioned') <> 'removed'
     OR public.post_publication_state_v1('removed', 'pending_review') <> 'removed' THEN
    RAISE EXCEPTION 'migration_63_verify: the state mapping is wrong';
  END IF;
  -- The runtime role reads the outbox and drives the drain functions; it cannot write the table directly.
  PERFORM count(*) FROM public.post_publication_events;
  -- Claim and prune are not called: they would lease or delete live rows. Their grant is what the API needs.
  IF NOT has_function_privilege('public.claim_post_publication_events_v1(text,integer,integer)', 'EXECUTE')
     OR NOT has_function_privilege('public.prune_post_publication_events_v1(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_63_verify: service_role cannot claim or prune';
  END IF;
  n := public.complete_post_publication_events_v1('migration-63-verify', '{}'::bigint[]);
  IF n <> 0 THEN RAISE EXCEPTION 'migration_63_verify: complete marked % rows for an owner with no lease', n; END IF;
  refused := false;
  BEGIN
    INSERT INTO public.post_publication_events (post_id, state, previous_state) VALUES (1, 'published', 'held');
  EXCEPTION WHEN insufficient_privilege THEN refused := true;
  END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_63_verify: service_role wrote the outbox directly'; END IF;
END $m63v$;
ROLLBACK;
DO $m63v$ DECLARE fn text; BEGIN
  IF (SELECT count(*) FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass AND NOT tgisinternal
        AND tgname IN ('post_publication_event_on_insert', 'post_publication_event_on_update') AND tgenabled = 'O'
        AND tgfoid = 'public.post_publication_event_record_v1()'::regprocedure) <> 2 THEN
    RAISE EXCEPTION 'migration_63_verify: the two triggers are not installed and enabled';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.post_publication_events'::regclass) THEN
    RAISE EXCEPTION 'migration_63_verify: RLS is off';
  END IF;
  IF has_table_privilege('anon', 'public.post_publication_events', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
     OR has_table_privilege('authenticated', 'public.post_publication_events', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') THEN
    RAISE EXCEPTION 'migration_63_verify: a client role can reach the outbox';
  END IF;
  FOREACH fn IN ARRAY ARRAY['public.post_publication_state_v1(text,text)', 'public.post_publication_event_record_v1()',
                            'public.claim_post_publication_events_v1(text,integer,integer)',
                            'public.complete_post_publication_events_v1(text,bigint[])', 'public.prune_post_publication_events_v1(integer)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'migration_63_verify: a client role can call %', fn;
    END IF;
  END LOOP;
  RAISE NOTICE 'migration_63_verify_ok';
END $m63v$;
