-- Release 2.2.19k (owner brief P1–P4, client contract S2), migration 61: pinned profile Verse posts (forward).
--
-- Owner, 19 Nov 2026: "pin a verse post to the top of the array … max of three pins". A profile's Verse posts are its
-- rows of profile_verse_publications, so a pin is on a publication.
--   profile_verse_pins          new table: one row per pinned publication (verse_id, pinned_at). It references the
--                               publication, not an account (the owner is the publication's), so it is outside
--                               DELETION_MANIFEST: erasure deletes the publication and the pin goes with it (CASCADE).
--   profile_verse_pin_guard     BEFORE INSERT/UPDATE on the pins: the database authority for the rules below, for any
--                               writer. Per owner it serialises on an advisory lock, then requires the publication
--                               'published' on an 'active', non-predefined Verse of the same owner, and refuses a 4th
--                               pin. READ COMMITTED only (a later snapshot could not see a concurrent pin).
--   pin_profile_verse_v1        new: pin as an owner. Answers {ok, code, pinned, changed, pins}; code is NOT_PUBLISHED,
--                               NOT_OWNER or PIN_LIMIT_REACHED on a refusal (nothing written). Idempotent.
--   unpin_profile_verse_v1      new: unpin as an owner; only ever removes the caller's own pin. Idempotent.
--   profile_verse_pins_v1       new: an owner's pins, newest Verse first (verse_id desc, the library's own key).
--   profile_verse_pin_drop      AFTER UPDATE triggers on profile_verse_publications (status leaves 'published', or the
--                               owner changes) and on verses (status leaves 'active', or the owner changes) delete the
--                               pin. A deleted publication (owner archive path, transfer, account lifecycle, erasure,
--                               a deleted Verse or account) drops it by ON DELETE CASCADE.
-- Grants: RLS on, no policy. service_role (the API) holds SELECT on the table and EXECUTE on the three functions; it
-- has no write privilege, so every pin is written by pin_profile_verse_v1. anon/authenticated/PUBLIC hold nothing.
-- No existing table, column, row, index or grant changes. Two triggers are added to existing tables (above).
-- Verify: PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m61$ BEGIN
  IF to_regclass('public.profile_verse_pins') IS NOT NULL THEN RAISE EXCEPTION 'm61_precondition: profile_verse_pins exists'; END IF;
  IF to_regprocedure('public.pin_profile_verse_v1(bigint,integer)') IS NOT NULL
     OR to_regprocedure('public.unpin_profile_verse_v1(bigint,integer)') IS NOT NULL
     OR to_regprocedure('public.profile_verse_pins_v1(bigint)') IS NOT NULL
     OR to_regprocedure('public.profile_verse_pin_guard()') IS NOT NULL
     OR to_regprocedure('public.drop_profile_verse_pin_v1()') IS NOT NULL THEN
    RAISE EXCEPTION 'm61_precondition: a migration 61 function exists';
  END IF;
  IF to_regclass('public.profile_verse_publications') IS NULL OR to_regclass('public.verses') IS NULL THEN
    RAISE EXCEPTION 'm61_precondition: profile_verse_publications or verses is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.profile_verse_publications'::regclass AND contype = 'p'
                   AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.profile_verse_publications'::regclass AND attname = 'verse_id')]::int2[]) THEN
    RAISE EXCEPTION 'm61_precondition: profile_verse_publications is not keyed by verse_id';
  END IF;
END $m61$;

CREATE TABLE public.profile_verse_pins (
  verse_id integer PRIMARY KEY REFERENCES public.profile_verse_publications(verse_id) ON DELETE CASCADE,
  pinned_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.profile_verse_pins IS
  'Release 2.2.19k S2: a pinned profile Verse post (at most 3 per owner). Written only by pin_profile_verse_v1; dropped when the publication or the Verse leaves the profile.';
ALTER TABLE public.profile_verse_pins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profile_verse_pins FROM PUBLIC;
REVOKE ALL ON TABLE public.profile_verse_pins FROM anon, authenticated, service_role;
GRANT SELECT ON TABLE public.profile_verse_pins TO service_role;

-- The invariant, for every writer. Lock order everywhere: the owner's advisory lock, then the Verse, then the
-- publication (the same order pin_profile_verse_v1 takes).
CREATE FUNCTION public.profile_verse_pin_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  owner_id bigint;
  v record;
  pub record;
  others integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.verse_id IS DISTINCT FROM OLD.verse_id THEN RAISE EXCEPTION 'profile_verse_pin_immutable' USING ERRCODE = 'P0001'; END IF;
    RETURN NEW;
  END IF;
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'profile_verse_pin_requires_read_committed' USING ERRCODE = 'P0001';
  END IF;
  SELECT p.owner_user_id INTO owner_id FROM public.profile_verse_publications p WHERE p.verse_id = NEW.verse_id;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'profile_verse_pin_not_published' USING ERRCODE = 'P0001'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('profile-verse-pins:' || owner_id::text, 0));
  SELECT x.owner_user_id, x.status, coalesce(x.is_predefined, false) AS predefined INTO v
    FROM public.verses x WHERE x.verse_id = NEW.verse_id FOR SHARE;
  SELECT p.owner_user_id, p.status INTO pub
    FROM public.profile_verse_publications p WHERE p.verse_id = NEW.verse_id FOR SHARE;
  IF v.owner_user_id IS DISTINCT FROM owner_id OR v.status IS DISTINCT FROM 'active' OR v.predefined IS DISTINCT FROM false
     OR pub.owner_user_id IS DISTINCT FROM owner_id OR pub.status IS DISTINCT FROM 'published' THEN
    RAISE EXCEPTION 'profile_verse_pin_not_published' USING ERRCODE = 'P0001';
  END IF;
  SELECT count(*) INTO others
    FROM public.profile_verse_pins k JOIN public.profile_verse_publications p ON p.verse_id = k.verse_id
   WHERE p.owner_user_id = owner_id AND k.verse_id <> NEW.verse_id;
  IF others >= 3 THEN RAISE EXCEPTION 'profile_verse_pin_limit' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER profile_verse_pin_guard
  BEFORE INSERT OR UPDATE ON public.profile_verse_pins
  FOR EACH ROW EXECUTE FUNCTION public.profile_verse_pin_guard();

-- Auto-drop. SECURITY DEFINER: the roles that update verses and publications hold no privilege on the pins.
CREATE FUNCTION public.drop_profile_verse_pin_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  DELETE FROM public.profile_verse_pins k WHERE k.verse_id = NEW.verse_id;
  RETURN NULL;
END $function$;
CREATE TRIGGER profile_verse_pin_drop
  AFTER UPDATE OF status, owner_user_id ON public.profile_verse_publications
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM 'published' OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id)
  EXECUTE FUNCTION public.drop_profile_verse_pin_v1();
CREATE TRIGGER profile_verse_pin_drop
  AFTER UPDATE OF status, owner_user_id ON public.verses
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM 'active' OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id)
  EXECUTE FUNCTION public.drop_profile_verse_pin_v1();

CREATE FUNCTION public.pin_profile_verse_v1(p_owner bigint, p_verse integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v record;
  pub record;
  others integer;
  code text;
  changed boolean := false;
BEGIN
  IF p_owner IS NULL OR p_verse IS NULL THEN RAISE EXCEPTION 'profile_verse_pin_arguments' USING ERRCODE = '22004'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('profile-verse-pins:' || p_owner::text, 0));
  SELECT x.owner_user_id, x.status, coalesce(x.is_predefined, false) AS predefined INTO v
    FROM public.verses x WHERE x.verse_id = p_verse FOR SHARE;
  IF NOT FOUND THEN
    code := 'NOT_PUBLISHED';
  ELSIF v.owner_user_id IS DISTINCT FROM p_owner THEN
    code := 'NOT_OWNER';
  ELSIF v.status IS DISTINCT FROM 'active' OR v.predefined THEN
    code := 'NOT_PUBLISHED';
  ELSE
    SELECT p.owner_user_id, p.status INTO pub
      FROM public.profile_verse_publications p WHERE p.verse_id = p_verse FOR SHARE;
    IF NOT FOUND OR pub.owner_user_id IS DISTINCT FROM p_owner OR pub.status IS DISTINCT FROM 'published' THEN
      code := 'NOT_PUBLISHED';
    ELSIF NOT EXISTS (SELECT 1 FROM public.profile_verse_pins k WHERE k.verse_id = p_verse) THEN
      SELECT count(*) INTO others
        FROM public.profile_verse_pins k JOIN public.profile_verse_publications p ON p.verse_id = k.verse_id
       WHERE p.owner_user_id = p_owner;
      IF others >= 3 THEN
        code := 'PIN_LIMIT_REACHED';
      ELSE
        INSERT INTO public.profile_verse_pins (verse_id) VALUES (p_verse);
        changed := true;
      END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'ok', code IS NULL,
    'code', code,
    'pinned', code IS NULL,
    'changed', changed,
    'pins', (SELECT coalesce(jsonb_agg(k.verse_id ORDER BY k.verse_id DESC), '[]'::jsonb)
               FROM public.profile_verse_pins k JOIN public.profile_verse_publications p ON p.verse_id = k.verse_id
              WHERE p.owner_user_id = p_owner));
END $function$;

CREATE FUNCTION public.unpin_profile_verse_v1(p_owner bigint, p_verse integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  n integer;
BEGIN
  IF p_owner IS NULL OR p_verse IS NULL THEN RAISE EXCEPTION 'profile_verse_pin_arguments' USING ERRCODE = '22004'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('profile-verse-pins:' || p_owner::text, 0));
  DELETE FROM public.profile_verse_pins k
   USING public.profile_verse_publications p
   WHERE k.verse_id = p_verse AND p.verse_id = k.verse_id AND p.owner_user_id = p_owner;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object(
    'ok', true,
    'code', NULL,
    'pinned', false,
    'changed', n > 0,
    'pins', (SELECT coalesce(jsonb_agg(k.verse_id ORDER BY k.verse_id DESC), '[]'::jsonb)
               FROM public.profile_verse_pins k JOIN public.profile_verse_publications p ON p.verse_id = k.verse_id
              WHERE p.owner_user_id = p_owner));
END $function$;

CREATE FUNCTION public.profile_verse_pins_v1(p_owner bigint)
 RETURNS TABLE(verse_id integer, pinned_at timestamptz)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT k.verse_id, k.pinned_at
    FROM public.profile_verse_pins k JOIN public.profile_verse_publications p ON p.verse_id = k.verse_id
   WHERE p.owner_user_id = p_owner AND p.status = 'published'
   ORDER BY k.verse_id DESC
$function$;

REVOKE ALL ON FUNCTION public.pin_profile_verse_v1(bigint, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.unpin_profile_verse_v1(bigint, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.profile_verse_pins_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pin_profile_verse_v1(bigint, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.unpin_profile_verse_v1(bigint, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.profile_verse_pins_v1(bigint) TO service_role;
REVOKE ALL ON FUNCTION public.profile_verse_pin_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.drop_profile_verse_pin_v1() FROM PUBLIC, anon, authenticated, service_role;

DO $m61$
DECLARE
  fn text;
  priv text;
BEGIN
  IF to_regclass('public.profile_verse_pins') IS NULL THEN RAISE EXCEPTION 'm61_postcondition: profile_verse_pins missing'; END IF;
  IF (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.profile_verse_pins'::regclass) IS NOT TRUE THEN
    RAISE EXCEPTION 'm61_postcondition: RLS is off';
  END IF;
  FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
    IF has_table_privilege('anon', 'public.profile_verse_pins', priv) OR has_table_privilege('authenticated', 'public.profile_verse_pins', priv)
       OR has_table_privilege('service_role', 'public.profile_verse_pins', priv) IS DISTINCT FROM (priv = 'SELECT') THEN
      RAISE EXCEPTION 'm61_postcondition: profile_verse_pins grants (%)', priv;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.pin_profile_verse_v1(bigint,integer)', 'public.unpin_profile_verse_v1(bigint,integer)', 'public.profile_verse_pins_v1(bigint)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR NOT has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'm61_postcondition: % grants', fn;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('profile_verse_pin_guard', 'profile_verse_pin_drop')) <> 3 THEN
    RAISE EXCEPTION 'm61_postcondition: triggers';
  END IF;
  RAISE NOTICE 'm61_ok';
END $m61$;
COMMIT;
