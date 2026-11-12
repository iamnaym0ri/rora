-- AESTHETIC MEMBERSHIP BACKFILL (owner report 12 Nov 2026: a new account opens Aesthetic and is told
-- "No subaccount found").
--
-- WRITTEN, NOT APPLIED. It inserts rows (no row is rewritten or deleted). Proven on disposable PostgreSQL
-- (tests/aestheticMembershipBackfill.pgproof.mjs). The owner decides; run by the owner or the owner's granted operator
-- session, AFTER the API that carries ensurePredefinedMembership is live (otherwise new sign-ups keep arriving stuck).
--
-- WHY: every account made since 26 May (c3ecdf427) got its Aesthetic persona from the legacy create_sub_account path
-- (verse_id NULL) and NO verse_memberships row. Every Verse request that carries verseId=1 resolves the persona through
-- the active membership and its subaccount_id (fetchSubAccountUser Mode 2), so those accounts got 404s. The fixed API
-- links the membership at sign-up, on a Hub join and on Verse entry; this links the accounts already stuck, so they are
-- fixed before they next open the Verse. Live 12 Nov: 5 such accounts (created 2026-06-17 .. 2026-11-12), none is 28/30.
--
-- WHAT: for each user with exactly the shape above (an ACTIVE, unpurged legacy Aesthetic persona and NO membership row
-- for verse 1 in ANY status), insert one active 'member' membership linked to that persona. A left or banned
-- membership is never touched. Each inserted row is tagged in metadata so the rollback removes exactly these rows.
-- Idempotent: a second run inserts nothing.
--
-- TRIGGERS: media_cache_invalidation (AFTER INSERT on verse_memberships) fires per inserted row, as for any join.
-- LOCKING: one row lock on verses(verse_id=1) (FOR SHARE) and the inserted rows, until COMMIT.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $aesthetic_backfill$
DECLARE v record; n integer;
BEGIN
  SELECT verse_id, slug, template_key, is_predefined, status INTO v FROM public.verses WHERE verse_id = 1 FOR SHARE;
  IF NOT FOUND OR v.slug IS DISTINCT FROM 'aesthetics' OR v.template_key IS DISTINCT FROM 'aesthetics'
    OR v.is_predefined IS DISTINCT FROM true OR v.status IS DISTINCT FROM 'active'
  THEN RAISE EXCEPTION 'Aesthetic identity drift; nothing changed'; END IF;

  INSERT INTO public.verse_memberships (verse_id, user_id, role, subaccount_id, status, joined_at, metadata)
  SELECT 1, s.user_id, 'member', s.id, 'active', s.created_at,
         jsonb_build_object('backfill', 'aesthetic-membership-2026-11-12')
    FROM public.verse_sub_accounts s
    JOIN public.rora r ON r.id = s.user_id
   WHERE s.versetype IN ('aesthetics', 'aesthetic')
     AND s.verse_id IS NULL
     AND s.deactivated_at IS NULL
     AND s.purged_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.verse_memberships m WHERE m.verse_id = 1 AND m.user_id = s.user_id)
     -- one persona per user (the legacy unique index); refuse to guess if that ever stops holding
     AND (SELECT count(*) FROM public.verse_sub_accounts t
           WHERE t.user_id = s.user_id AND t.versetype IN ('aesthetics', 'aesthetic')) = 1
  ON CONFLICT (verse_id, user_id) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RAISE NOTICE 'Aesthetic membership backfill: % membership(s) inserted', n;
END
$aesthetic_backfill$;

COMMIT;
