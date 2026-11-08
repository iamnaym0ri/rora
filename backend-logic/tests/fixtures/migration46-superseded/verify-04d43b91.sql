-- Post-apply check for migration 46 (read-only; run in the grant session after the apply). Catalog only: the two
-- once-only indexes (unique, valid, the exact keys and predicates), the removal trigger (enabled, AFTER, row level,
-- INSERT + UPDATE OF visibility_state) and its SECURITY DEFINER function (fixed search_path, no EXECUTE for PUBLIC).
-- Behaviour is proven on PostgreSQL 17 by backend-logic/tests/versePostOutcomeOnce.pgproof.mjs.
BEGIN TRANSACTION READ ONLY;
DO $$
DECLARE d text; t record; f record;
BEGIN
  SELECT pg_get_indexdef(i.indexrelid) INTO d FROM pg_index i
   WHERE i.indexrelid = to_regclass('public.verse_owner_audit_post_removed_once') AND i.indisunique AND i.indisvalid AND i.indisready;
  IF d IS NULL OR d !~ 'ON public\.verse_owner_audit_events USING btree \(verse_id, target_id\) WHERE \(action_type = ''verse\.post\.removed''::text\)$' THEN
    RAISE EXCEPTION 'migration_46_verify_removed_index (%)', coalesce(d, 'absent');
  END IF;
  SELECT pg_get_indexdef(i.indexrelid) INTO d FROM pg_index i
   WHERE i.indexrelid = to_regclass('public.verse_owner_audit_post_operation_once') AND i.indisunique AND i.indisvalid AND i.indisready;
  IF d IS NULL OR d !~ 'USING btree \(verse_id, action_type, \(\(metadata ->> ''operation''::text\)\)\) WHERE \(\(action_type = ANY \(ARRAY\[''verse\.post\.refused''::text, ''verse\.post\.failed''::text\]\)\) AND \(metadata \? ''operation''::text\)\)$' THEN
    RAISE EXCEPTION 'migration_46_verify_operation_index (%)', coalesce(d, 'absent');
  END IF;
  SELECT tg.tgenabled, pg_get_triggerdef(tg.oid) AS def, p.oid AS fn INTO t FROM pg_trigger tg JOIN pg_proc p ON p.oid = tg.tgfoid
   WHERE tg.tgrelid = 'public.moderation_subject_state'::regclass AND tg.tgname = 'verse_post_outcome_removed' AND NOT tg.tgisinternal;
  IF t IS NULL OR t.tgenabled <> 'O'
     OR t.def !~ 'AFTER INSERT OR UPDATE OF visibility_state ON public\.moderation_subject_state FOR EACH ROW EXECUTE FUNCTION verse_post_outcome_note_removed_v1\(\)$' THEN
    RAISE EXCEPTION 'migration_46_verify_trigger (%)', coalesce(t.def, 'absent');
  END IF;
  SELECT p.prosecdef, p.proconfig, p.proacl INTO f FROM pg_proc p WHERE p.oid = t.fn;
  IF NOT f.prosecdef OR NOT ('search_path=pg_catalog, public' = ANY (f.proconfig))
     OR EXISTS (SELECT 1 FROM aclexplode(coalesce(f.proacl, acldefault('f', 0::oid))) a WHERE a.grantee = 0) THEN
    RAISE EXCEPTION 'migration_46_verify_function';
  END IF;
  RAISE NOTICE 'migration_46_verify_passed';
END $$;
ROLLBACK;
