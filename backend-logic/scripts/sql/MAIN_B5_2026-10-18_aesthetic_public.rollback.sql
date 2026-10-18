-- MAIN-B5 §12.2 rollback: Aesthetic back to MAIN-B4's invite_only.
-- SENSITIVE (rewrites the same row). Same identity preconditions. Run only if
-- the owner reverses B5-12.2. With the B5 backend still deployed this restores
-- B4's first-generation placement and admission for Aesthetic; memberships and
-- personas created meanwhile stay (nothing is deleted).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $b5_aesthetic_rollback$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM public.verses WHERE verse_id = 1 FOR UPDATE;
  IF NOT FOUND OR v.slug IS DISTINCT FROM 'aesthetics' OR v.is_predefined IS DISTINCT FROM true OR v.status IS DISTINCT FROM 'active'
  THEN RAISE EXCEPTION 'MAIN-B5 Aesthetic identity drift; nothing changed'; END IF;
  IF v.visibility = 'public' THEN
    UPDATE public.verses SET visibility = 'invite_only' WHERE verse_id = 1;
  ELSIF v.visibility IS DISTINCT FROM 'invite_only' THEN
    RAISE EXCEPTION 'MAIN-B5 Aesthetic visibility drift (%); nothing changed', v.visibility;
  END IF;
END
$b5_aesthetic_rollback$;
COMMIT;
