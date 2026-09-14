-- Protected fields: the remaining address copies, the constraints that stood
-- between sealed rows and the live schema, the age-derivative guard, and the
-- triggers that keep sealed copies honest while older writers still run.
--
-- Compatible with the running code: new columns are nullable and unread by
-- anything deployed today; relaxing NOT NULL admits the rows the sealed code
-- writes without changing what the deployed code writes; each relaxed column
-- gains a CHECK that one representation of the address is still present, so
-- no row can lose its address altogether.
--
-- Why the relaxations are here and not in the sealed step: `rora.email`,
-- `pending_signups.email` and `waitlist_signups.email` were still NOT NULL in
-- production, while the sealed step's `save_user_v2` inserts a NULL readable
-- address. A proof on a minimal schema with a nullable column could not see
-- that; the restored production schema does.
--
--   username_reservations.reserved_for_email_enc / _bidx          context `username_reservations:reservation:email`
--   username_reservation_requests.kickstarter_email_enc / _bidx   context `username_reservation_requests:request:email`
--   The blind indexes are keyed equality tokens: an exact-address lookup, never a substring search.
-- The settings snapshot copy (`rora_main_settings.settings.account.email`) needs
-- no column: it stops being stored and is resolved from the account at read time.
BEGIN;

ALTER TABLE public.username_reservations
  ADD COLUMN IF NOT EXISTS reserved_for_email_enc text,
  ADD COLUMN IF NOT EXISTS reserved_for_email_bidx text;
CREATE INDEX IF NOT EXISTS username_reservations_email_bidx_idx
  ON public.username_reservations (reserved_for_email_bidx) WHERE reserved_for_email_bidx IS NOT NULL;

ALTER TABLE public.username_reservation_requests
  ADD COLUMN IF NOT EXISTS kickstarter_email_enc text,
  ADD COLUMN IF NOT EXISTS kickstarter_email_bidx text;
CREATE INDEX IF NOT EXISTS username_reservation_requests_email_bidx_idx
  ON public.username_reservation_requests (kickstarter_email_bidx) WHERE kickstarter_email_bidx IS NOT NULL;

-- Relax NOT NULL, keep "some representation is present". NOT VALID then
-- VALIDATE: the scan runs without blocking writes for its duration.
DO $$
DECLARE
  spec record;
BEGIN
  FOR spec IN SELECT * FROM (VALUES
    ('rora',                          'email',              'rora_email_present',                          'email IS NOT NULL OR email_enc IS NOT NULL'),
    ('pending_signups',               'email',              'pending_signups_email_present',               'email IS NOT NULL OR email_enc IS NOT NULL'),
    ('waitlist_signups',              'email',              'waitlist_signups_email_present',              'email IS NOT NULL OR email_enc IS NOT NULL'),
    ('email_verification_codes',      'email',              'email_verification_codes_email_present',      'email IS NOT NULL OR email_bidx IS NOT NULL'),
    ('username_reservations',         'reserved_for_email', 'username_reservations_email_present',         'reserved_for_email IS NOT NULL OR reserved_for_email_enc IS NOT NULL'),
    ('username_reservation_requests', 'kickstarter_email',  'username_reservation_requests_email_present', 'kickstarter_email IS NOT NULL OR kickstarter_email_enc IS NOT NULL')
  ) AS t(tbl, col, con, expr) LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', spec.tbl, spec.col);
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = spec.con AND conrelid = format('public.%I', spec.tbl)::regclass) THEN
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID', spec.tbl, spec.con, spec.expr);
    END IF;
    EXECUTE format('ALTER TABLE public.%I VALIDATE CONSTRAINT %I', spec.tbl, spec.con);
  END LOOP;
END $$;

-- ── Age derivatives are the database's to decide ───────────────────────────
-- `age_band` and `is_minor` drive the 16+ screen and teen privacy defaults
-- once the birthday is sealed, so they must not be writable on their own.
--   * A readable birthday present: the derivatives are recomputed here from
--     that date (UTC) on every write that touches the birthday or the
--     derivatives — whatever a writer supplied is replaced.
--   * Sealed-only: the derivatives may change only in the same write that
--     stores a freshly sealed birthday (a correction, a signup, the daily
--     transition recheck), because only the application holding the data key
--     can produce that envelope; a derivative-only write is refused.
-- No transition date is stored: the band is recomputed, never scheduled.
CREATE OR REPLACE FUNCTION public.age_band_v1(b date, p_today date DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = 'pg_catalog' AS $$
  SELECT CASE
    WHEN b IS NULL THEN NULL
    ELSE (SELECT CASE WHEN y < 16 THEN 'under_16' WHEN y < 18 THEN '16_17' WHEN y < 25 THEN '18_24' WHEN y < 35 THEN '25_34'
                      WHEN y < 45 THEN '35_44' WHEN y < 55 THEN '45_54' ELSE '55_plus' END
          FROM (SELECT extract(year FROM p_today) - extract(year FROM b)
                       - CASE WHEN to_char(p_today, 'MM-DD') < to_char(b, 'MM-DD') THEN 1 ELSE 0 END AS y) t)
  END;
$$;

-- SECURITY DEFINER like the other row guards here: the schema's default
-- privileges grant EXECUTE on new functions to their owner only, and the
-- writer (service_role through PostgREST) must not need EXECUTE on age_band_v1.
CREATE OR REPLACE FUNCTION public.rora_age_derivatives_guard_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.birth_date IS NOT DISTINCT FROM OLD.birth_date
     AND NEW.birth_date_enc IS NOT DISTINCT FROM OLD.birth_date_enc
     AND NEW.age_band IS NOT DISTINCT FROM OLD.age_band
     AND NEW.is_minor IS NOT DISTINCT FROM OLD.is_minor THEN
    RETURN NEW;
  END IF;
  IF NEW.birth_date IS NOT NULL THEN
    NEW.age_band := public.age_band_v1(NEW.birth_date);
    NEW.is_minor := NEW.age_band IN ('under_16', '16_17');
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.birth_date_enc IS NOT DISTINCT FROM OLD.birth_date_enc
     AND (NEW.age_band IS DISTINCT FROM OLD.age_band OR NEW.is_minor IS DISTINCT FROM OLD.is_minor) THEN
    RAISE EXCEPTION 'age_derivatives_immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS age_derivatives_guard ON public.rora;
CREATE TRIGGER age_derivatives_guard BEFORE INSERT OR UPDATE ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.rora_age_derivatives_guard_v1();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rora_age_derivatives_consistent' AND conrelid = 'public.rora'::regclass) THEN
    ALTER TABLE public.rora ADD CONSTRAINT rora_age_derivatives_consistent
      CHECK ((age_band IS NULL AND is_minor IS NULL)
          OR (age_band IS NOT NULL AND is_minor IS NOT NULL AND is_minor = (age_band IN ('under_16', '16_17')))) NOT VALID;
  END IF;
  ALTER TABLE public.rora VALIDATE CONSTRAINT rora_age_derivatives_consistent;
END $$;

-- ── Older writers keep the sealed copies honest ─────────────────────────────
-- A writer that knows nothing about sealed columns (the deployed code during a
-- rolling deploy, or after a code rollback) can change the readable address or
-- birthday. Lookups and sealed-mode reads use the index and the envelope, so a
-- stale pair would answer for the OLD value — a sign-in code to a former
-- address, a lookup that finds the wrong account. A readable change that
-- arrives without a matching new index/envelope drops the stale sealed copy;
-- the backfill seals the new value. Retirement (readable value set to NULL)
-- is not a change of value and keeps the sealed copy.
CREATE OR REPLACE FUNCTION public.rora_sealed_copies_follow_plaintext_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  -- Only a change FROM a readable value counts; filling a retired value back in
  -- from its envelope (the rollback restore) keeps the envelope.
  IF OLD.email IS NOT NULL AND NEW.email IS NOT NULL AND NEW.email IS DISTINCT FROM OLD.email
     AND NEW.email_bidx IS NOT DISTINCT FROM OLD.email_bidx AND NEW.email_enc IS NOT DISTINCT FROM OLD.email_enc THEN
    NEW.email_enc := NULL;
    NEW.email_bidx := NULL;
  END IF;
  IF OLD.birth_date IS NOT NULL AND NEW.birth_date IS NOT NULL AND NEW.birth_date IS DISTINCT FROM OLD.birth_date
     AND NEW.birth_date_enc IS NOT DISTINCT FROM OLD.birth_date_enc THEN
    NEW.birth_date_enc := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.rora_age_derivatives_guard_v1(), public.rora_sealed_copies_follow_plaintext_v1() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS aa_sealed_copies_follow_plaintext ON public.rora;
CREATE TRIGGER aa_sealed_copies_follow_plaintext BEFORE UPDATE ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.rora_sealed_copies_follow_plaintext_v1();

-- Conversion progress for the copies: counts only, never a value.
CREATE OR REPLACE FUNCTION public.protected_fields_copies_progress_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'username_reservations', jsonb_build_object(
      'total', (SELECT count(*) FROM username_reservations),
      'sealed', (SELECT count(*) FROM username_reservations WHERE reserved_for_email_bidx IS NOT NULL),
      'plaintext', (SELECT count(*) FROM username_reservations WHERE reserved_for_email IS NOT NULL)),
    'username_reservation_requests', jsonb_build_object(
      'total', (SELECT count(*) FROM username_reservation_requests),
      'sealed', (SELECT count(*) FROM username_reservation_requests WHERE kickstarter_email_bidx IS NOT NULL),
      'plaintext', (SELECT count(*) FROM username_reservation_requests WHERE kickstarter_email IS NOT NULL)),
    'email_verification_codes', jsonb_build_object(
      'total', (SELECT count(*) FROM email_verification_codes),
      'indexed', (SELECT count(*) FROM email_verification_codes WHERE email_bidx IS NOT NULL),
      'plaintext', (SELECT count(*) FROM email_verification_codes WHERE email IS NOT NULL)),
    'oauth_identities', jsonb_build_object(
      'total', (SELECT count(*) FROM oauth_identities),
      'plaintext', (SELECT count(*) FROM oauth_identities WHERE email IS NOT NULL)),
    'rora_main_settings', jsonb_build_object(
      'total', (SELECT count(*) FROM rora_main_settings),
      'snapshotEmailPresent', (SELECT count(*) FROM rora_main_settings WHERE (settings -> 'account' ->> 'email') IS NOT NULL))
  );
$$;
REVOKE ALL ON FUNCTION public.protected_fields_copies_progress_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protected_fields_copies_progress_v1() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
