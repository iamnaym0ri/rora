-- MAIN-B5 §12.2 (C5-12): AESTHETIC VERSE BECOMES PUBLIC AGAIN
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. SENSITIVE (AGENTS.md: rewrites an
-- existing row and changes access semantics; it reverses MAIN-B4's step 5 for
-- Aesthetic only). Proven on disposable PostgreSQL 17.6
-- (tests/mainBatch5AestheticPublic.pgproof.mjs). The owner decides; applied
-- only by the owner or the owner's granted operator session.
--
-- OWNER DECISION 2026-10-17: Aesthetic leaves First generation and becomes
-- Public, not invite-only, because every new Rora user is joined to it.
--
-- WHAT B4 DID (step5-first-generation.sql, applied with R2): set verse 1
-- `visibility` from 'public' to 'invite_only' and left builder_config alone
-- (predefined rows have no builder privacy). This sets it back, for verse 1
-- only, with the same identity preconditions B4 checked. Tech, Anime, Car and
-- every other first-generation Verse are untouched.
--
-- EFFECT (with the B5 backend): Aesthetic's posts follow the public-Verse read
-- rule (public posts readable by signed-in non-members, as before B4); a
-- non-member may join it from a share prompt or its preview; the Library lists
-- it on the Public shelf; starter onboarding joins new users to it again
-- (B4 had stopped that: onboarding skips first-generation Verses). Without
-- the B5 backend, B4's code still treats Aesthetic as first generation.
--
-- TRIGGERS that fire on this UPDATE (live catalog 2026-10-18), the same set
-- B4's reverse update went through: profile_verse_publication_sync (verse 1 is
-- predefined with no owner: it only clears publications, of which there are
-- none), media_reference_fence/index, media_cache_invalidation and
-- media_upload_finalize (media authority for verse 1 is recomputed: its media
-- become public again), verses_builder_config_freeze (builder_config not
-- written). guard_lifecycle_verse_change does not fire (status/owner unchanged).
--
-- LOCKING: one row lock on verses(verse_id=1) until COMMIT.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $b5_aesthetic$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM public.verses WHERE verse_id = 1 FOR UPDATE;
  IF NOT FOUND OR v.slug IS DISTINCT FROM 'aesthetics' OR v.template_key IS DISTINCT FROM 'aesthetics'
    OR v.is_predefined IS DISTINCT FROM true OR v.status IS DISTINCT FROM 'active'
    OR v.compiled_payload->'manifest'->'recipe'->>'key' IS NOT NULL
    OR EXISTS (SELECT 1 FROM public.verse_recipe_instances WHERE verse_id = 1)
  THEN RAISE EXCEPTION 'MAIN-B5 Aesthetic identity drift; nothing changed'; END IF;
  IF v.visibility = 'public' THEN
    RAISE NOTICE 'MAIN-B5 Aesthetic already public; nothing changed';
  ELSIF v.visibility = 'invite_only' AND v.builder_config->>'privacy' IS NULL THEN
    UPDATE public.verses SET visibility = 'public' WHERE verse_id = 1;
    RAISE NOTICE 'MAIN-B5 Aesthetic set public (1 row)';
  ELSE
    RAISE EXCEPTION 'MAIN-B5 Aesthetic visibility drift (%); nothing changed', v.visibility;
  END IF;
END
$b5_aesthetic$;

COMMIT;
