-- VERSE-B6S2 custom-role identity rollback. Owner-run only, under the same grant.
-- Drops apply_verse_custom_roles_v1 and restores the two tokens of
-- mutate_self_verse_membership_v1. No data changes: role definitions and holder
-- rows written by the new function stay as the owner left them.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[], jsonb);
DROP FUNCTION IF EXISTS public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[]);
DO $restore$
DECLARE
  def text;
  block_start int;
  block_end int;
BEGIN
  SELECT pg_get_functiondef(oid) INTO def FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace;
  IF def IS NULL OR position('custom_role_undefined' IN def) = 0 THEN RETURN; END IF;
  def := replace(def, 'WHERE verse_id = v_membership.verse_id FOR SHARE;', 'WHERE verse_id = v_membership.verse_id;');
  block_start := position(E'\n  -- VERSE-B6S2: a custom role may only be SET' IN def);
  block_end := position(E'  END IF;\n  IF v_next_status = ''active'' THEN' IN def);
  IF block_start = 0 OR block_end = 0 OR block_end < block_start THEN
    RAISE EXCEPTION 'custom-role rollback: patched block not found as written';
  END IF;
  def := substr(def, 1, block_start) || substr(def, block_end + length(E'  END IF;\n'));
  EXECUTE def;
END
$restore$;
COMMIT;
