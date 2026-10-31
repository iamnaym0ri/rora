-- Rollback of PLATFORM-SWEEP migration 21 (oauth_identities: anon/authenticated revoke + the Apple token column).
--
-- Data-preserving: it REFUSES while any row holds a sealed Apple token (the column then carries data a
-- revocation at deletion needs; keep it and roll back code only). With no token stored it drops the column
-- and restores exactly the prior table privileges (anon: SELECT, MAINTAIN; authenticated: SELECT, DELETE,
-- MAINTAIN), in that order, so the column is never readable by those roles. Re-running refuses.
-- Before rolling back the column, make Apple unavailable again (unset the APPLE_* variables or roll the API
-- back): availability needs the column, and new Apple sign-ins would otherwise fail at storage.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.oauth_identities'::regclass
                  AND attname = 'provider_refresh_token_enc' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'migration 21 rollback: provider_refresh_token_enc is absent (not applied, or already rolled back)';
  END IF;
  IF EXISTS (SELECT 1 FROM public.oauth_identities WHERE provider_refresh_token_enc IS NOT NULL) THEN
    RAISE EXCEPTION 'migration 21 rollback: Apple tokens are stored; keep the column and roll back code only';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee
              WHERE c.oid = 'public.oauth_identities'::regclass AND r.rolname IN ('anon', 'authenticated')) THEN
    RAISE EXCEPTION 'migration 21 rollback: anon/authenticated already hold privileges (drift), refusing';
  END IF;
END
$$;

ALTER TABLE public.oauth_identities DROP COLUMN provider_refresh_token_enc;

GRANT SELECT, MAINTAIN ON TABLE public.oauth_identities TO anon;
GRANT SELECT, DELETE, MAINTAIN ON TABLE public.oauth_identities TO authenticated;

COMMIT;
