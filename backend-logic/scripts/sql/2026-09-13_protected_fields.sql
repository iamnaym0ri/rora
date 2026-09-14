-- Protected fields, step 1 of 2: ADDITIVE columns for sealed private
-- identifiers and birthdays, plus their lookup indexes.
--
-- Compatible with the running code: every new column is nullable and unread
-- by anything deployed today. In `RORA_PROTECTED_FIELDS=dual` the next code
-- writes plaintext AND the sealed copy + keyed blind index, reads through the
-- index first, and a backfill fills existing rows. Step 2
-- (`PREPARED_2026-09-13_protected_fields_sealed.sql`, NOT applied here)
-- replaces the functions and triggers that still read the plaintext column,
-- and only after that may plaintext be retired. The order is deliberate:
-- production data conversion follows the code that reads it.
--
-- Column vocabulary (see roraArch/contracts/protectedFields.js):
--   *_enc    AES-256-GCM envelope, bound to (table, row id, field)
--   *_bidx   keyed blind index of the normalised value — equality only, still
--            linkable across rows, never anonymisation
--   age_band / is_minor   the readable derivatives of a birthday: a coarse
--            bucket and a flag, recomputed by an authorised recheck; NOT a
--            transition date
BEGIN;

-- Accounts.
ALTER TABLE public.rora
  ADD COLUMN IF NOT EXISTS email_enc text,
  ADD COLUMN IF NOT EXISTS email_bidx text,
  ADD COLUMN IF NOT EXISTS birth_date_enc text,
  ADD COLUMN IF NOT EXISTS age_band text,
  ADD COLUMN IF NOT EXISTS is_minor boolean;
ALTER TABLE public.rora DROP CONSTRAINT IF EXISTS rora_age_band_vocabulary;
ALTER TABLE public.rora ADD CONSTRAINT rora_age_band_vocabulary
  CHECK (age_band IS NULL OR age_band IN ('under_16', '16_17', '18_24', '25_34', '35_44', '45_54', '55_plus'));
-- Uniqueness on the index token. `rora_email_lower_uniq` stays until the
-- sealed cutover: it is the only thing enforcing uniqueness for rows that
-- have not been backfilled yet.
CREATE UNIQUE INDEX IF NOT EXISTS rora_email_bidx_uniq ON public.rora (email_bidx) WHERE email_bidx IS NOT NULL;

-- Pending signups: the address is looked up by equality during the flow.
ALTER TABLE public.pending_signups
  ADD COLUMN IF NOT EXISTS email_enc text,
  ADD COLUMN IF NOT EXISTS email_bidx text;
CREATE INDEX IF NOT EXISTS pending_signups_email_bidx_idx ON public.pending_signups (email_bidx, created_at DESC) WHERE email_bidx IS NOT NULL;

-- Verification codes: the address is a lookup key and a verifier context; the
-- sealed copy is not needed (the flow already holds the address it mailed to).
ALTER TABLE public.email_verification_codes
  ADD COLUMN IF NOT EXISTS email_bidx text;
CREATE INDEX IF NOT EXISTS email_verification_codes_bidx_idx ON public.email_verification_codes (email_bidx, purpose, created_at DESC) WHERE email_bidx IS NOT NULL;

-- OAuth identities: the provider's address, compared on link.
ALTER TABLE public.oauth_identities
  ADD COLUMN IF NOT EXISTS email_enc text,
  ADD COLUMN IF NOT EXISTS email_bidx text;

-- Waitlist: uniqueness is the only lookup.
ALTER TABLE public.waitlist_signups
  ADD COLUMN IF NOT EXISTS email_enc text,
  ADD COLUMN IF NOT EXISTS email_bidx text;
CREATE UNIQUE INDEX IF NOT EXISTS waitlist_signups_email_bidx_uniq ON public.waitlist_signups (email_bidx) WHERE email_bidx IS NOT NULL;

-- A readable, restricted view of conversion progress for the verify step —
-- counts only, never a value.
CREATE OR REPLACE FUNCTION public.protected_fields_progress_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'rora', jsonb_build_object(
      'total', (SELECT count(*) FROM rora),
      'emailSealed', (SELECT count(*) FROM rora WHERE email_enc IS NOT NULL AND email_bidx IS NOT NULL),
      'emailPlaintext', (SELECT count(*) FROM rora WHERE email IS NOT NULL),
      'birthdaySealed', (SELECT count(*) FROM rora WHERE birth_date_enc IS NOT NULL),
      'birthdayPlaintext', (SELECT count(*) FROM rora WHERE birth_date IS NOT NULL),
      'birthdayAbsent', (SELECT count(*) FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL)),
    'pending_signups', jsonb_build_object('total', (SELECT count(*) FROM pending_signups), 'sealed', (SELECT count(*) FROM pending_signups WHERE email_bidx IS NOT NULL)),
    'email_verification_codes', jsonb_build_object('total', (SELECT count(*) FROM email_verification_codes), 'indexed', (SELECT count(*) FROM email_verification_codes WHERE email_bidx IS NOT NULL)),
    'oauth_identities', jsonb_build_object('total', (SELECT count(*) FROM oauth_identities), 'sealed', (SELECT count(*) FROM oauth_identities WHERE email_bidx IS NOT NULL OR email IS NULL)),
    'waitlist_signups', jsonb_build_object('total', (SELECT count(*) FROM waitlist_signups), 'sealed', (SELECT count(*) FROM waitlist_signups WHERE email_bidx IS NOT NULL))
  );
$$;
REVOKE ALL ON FUNCTION public.protected_fields_progress_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protected_fields_progress_v1() TO service_role;

COMMIT;
