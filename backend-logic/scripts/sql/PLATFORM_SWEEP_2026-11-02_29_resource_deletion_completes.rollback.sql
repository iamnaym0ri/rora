-- PLATFORM-SWEEP 29 rollback (release 2.2.3; PS-FUNC-API-070 / 069 extension). Lock first, then:
--   * drop the settle trigger and its function (deleted resources' admissions are no longer settled; already
--     cancelled admissions STAY cancelled: re-opening a check of content that no longer exists would be wrong, and
--     nothing is deleted);
--   * restore the live CHECK verse_resources_content_chk (md5 e3cc54e42e29517b4b218b103459d1bf): VALIDATED when no row
--     violates it, otherwise NOT VALID, so scrubbed deleted rows are kept (no row is lost) and every new write is
--     checked by the old rule again.
-- Running it when 29 is not applied changes nothing. Order at a release rollback: independent of the API; after it,
-- resource deletions retry their scrub without completing again (the 070 state).
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.verse_resources IN ACCESS EXCLUSIVE MODE;

DROP TRIGGER IF EXISTS settle_deleted_resource_admission ON public.verse_resources;
DROP FUNCTION IF EXISTS public.settle_deleted_resource_admission_v1();

DO $rollback$
DECLARE
  def text;
  live_expr constant text := '((((resource_type = ''link''::text) AND (url IS NOT NULL) AND (length(TRIM(BOTH FROM url)) > 0)) OR ((resource_type = ''text''::text) AND (((description IS NOT NULL) AND (length(TRIM(BOTH FROM description)) > 0)) OR (metadata ? ''body''::text))) OR ((resource_type = ANY (ARRAY[''file''::text, ''image''::text, ''pdf''::text])) AND (storage_object_key IS NOT NULL) AND (length(TRIM(BOTH FROM storage_object_key)) > 0))))';
  live_md5 constant text := 'e3cc54e42e29517b4b218b103459d1bf';
  violating bigint;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c
   WHERE c.conrelid = 'public.verse_resources'::regclass AND c.conname = 'verse_resources_content_chk';
  IF def IS NOT NULL AND position('''deleted''::text' IN def) = 0 THEN
    RAISE NOTICE 'PS-SWEEP 29 is not applied to verse_resources_content_chk; constraint unchanged';
    RETURN;
  END IF;
  IF md5('CHECK ' || live_expr) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 29 rollback refused: the restore text does not hash to the live md5';
  END IF;
  IF def IS NOT NULL THEN EXECUTE 'ALTER TABLE public.verse_resources DROP CONSTRAINT verse_resources_content_chk'; END IF;
  EXECUTE format('SELECT count(*) FROM public.verse_resources WHERE NOT coalesce(%s, true)', live_expr) INTO violating;
  IF violating = 0 THEN
    EXECUTE format('ALTER TABLE public.verse_resources ADD CONSTRAINT verse_resources_content_chk CHECK %s', live_expr);
  ELSE
    EXECUTE format('ALTER TABLE public.verse_resources ADD CONSTRAINT verse_resources_content_chk CHECK %s NOT VALID', live_expr);
    RAISE NOTICE 'PS-SWEEP 29 rollback: % scrubbed deleted row(s) kept; the restored CHECK is NOT VALID for them and applies to every new write', violating;
  END IF;
END
$rollback$;

COMMIT;
