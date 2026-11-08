-- Post-apply check for migration 46 (read-only; run in the grant session after the apply). Catalog only: the two
-- once-only indexes (on the owner-log table itself: unique, valid, the exact keys and predicates), the removal trigger
-- (on moderation_subject_state: enabled, AFTER, row level, INSERT + UPDATE OF visibility_state, calling
-- public.verse_post_outcome_note_removed_v1) and that function (SECURITY DEFINER, search_path fixed to
-- pg_catalog, public, no EXECUTE for PUBLIC). Behaviour is proven on PostgreSQL 17 by
-- backend-logic/tests/versePostOutcomeOnce.pgproof.mjs.
-- iMac #2228 (PS-SEC-DB-769): every condition fails CLOSED. A missing row, a NULL setting (e.g. RESET search_path
-- leaves proconfig NULL) or an index of the same name on another table is a failure, never a pass: each test is
-- written as "<expected> IS NOT TRUE", so NULL raises.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE
  audit regclass := to_regclass('public.verse_owner_audit_events');
  mss regclass := to_regclass('public.moderation_subject_state');
  d text;
  t record;
  f record;
BEGIN
  IF audit IS NULL OR mss IS NULL THEN RAISE EXCEPTION 'migration_46_verify_tables_absent'; END IF;

  SELECT pg_get_indexdef(i.indexrelid) INTO d FROM pg_index i
   WHERE i.indexrelid = to_regclass('public.verse_owner_audit_post_removed_once') AND i.indrelid = audit
     AND i.indisunique AND i.indisvalid AND i.indisready;
  IF (d ~ '^CREATE UNIQUE INDEX verse_owner_audit_post_removed_once ON public\.verse_owner_audit_events USING btree \(verse_id, target_id\) WHERE \(action_type = ''verse\.post\.removed''::text\)$') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_46_verify_removed_index (%)', coalesce(d, 'absent from the owner log');
  END IF;

  d := NULL;
  SELECT pg_get_indexdef(i.indexrelid) INTO d FROM pg_index i
   WHERE i.indexrelid = to_regclass('public.verse_owner_audit_post_operation_once') AND i.indrelid = audit
     AND i.indisunique AND i.indisvalid AND i.indisready;
  IF (d ~ '^CREATE UNIQUE INDEX verse_owner_audit_post_operation_once ON public\.verse_owner_audit_events USING btree \(verse_id, action_type, \(\(metadata ->> ''operation''::text\)\)\) WHERE \(\(action_type = ANY \(ARRAY\[''verse\.post\.refused''::text, ''verse\.post\.failed''::text\]\)\) AND \(metadata \? ''operation''::text\)\)$') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_46_verify_operation_index (%)', coalesce(d, 'absent from the owner log');
  END IF;

  SELECT tg.tgenabled, pg_get_triggerdef(tg.oid) AS def, p.oid AS fn INTO t
    FROM pg_trigger tg JOIN pg_proc p ON p.oid = tg.tgfoid
   WHERE tg.tgrelid = mss AND tg.tgname = 'verse_post_outcome_removed' AND NOT tg.tgisinternal
     AND p.pronamespace = 'public'::regnamespace AND p.proname = 'verse_post_outcome_note_removed_v1' AND p.pronargs = 0;
  IF (t.tgenabled = 'O') IS NOT TRUE
     OR (t.def ~ 'AFTER INSERT OR UPDATE OF visibility_state ON public\.moderation_subject_state FOR EACH ROW EXECUTE FUNCTION (public\.)?verse_post_outcome_note_removed_v1\(\)$') IS NOT TRUE THEN
    RAISE EXCEPTION 'migration_46_verify_trigger (%)', coalesce(t.def, 'absent');
  END IF;

  SELECT p.prosecdef, p.proconfig, p.proacl, p.proowner INTO f FROM pg_proc p WHERE p.oid = t.fn;
  IF f.prosecdef IS NOT TRUE
     OR ('search_path=pg_catalog, public' = ANY (f.proconfig)) IS NOT TRUE
     OR (cardinality(f.proconfig) = 1) IS NOT TRUE
     OR EXISTS (SELECT 1 FROM aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a WHERE a.grantee = 0 AND a.privilege_type = 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_46_verify_function';
  END IF;

  RAISE NOTICE 'migration_46_verify_passed';
END $$;
ROLLBACK;
