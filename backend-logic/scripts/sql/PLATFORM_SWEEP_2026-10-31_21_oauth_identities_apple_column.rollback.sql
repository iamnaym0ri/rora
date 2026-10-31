-- Rollback of PLATFORM-SWEEP migration 21 (oauth_identities: anon/authenticated revoke + the Apple token column).
--
-- Data-preserving: it REFUSES while any row holds a sealed Apple token (the column then carries data a
-- revocation at deletion needs; keep it and roll back code only). With no token stored it drops the column
-- and restores exactly the prior table privileges (anon: SELECT, MAINTAIN; authenticated: SELECT, DELETE,
-- MAINTAIN), in that order, so the column is never readable by those roles. Re-running refuses.
-- Before rolling back the column, make Apple unavailable again (unset the APPLE_* variables or roll the API
-- back): availability needs the column, and new Apple sign-ins would otherwise fail at storage.
--
-- Concurrency (PS-SEC-DB-721): the ACCESS EXCLUSIVE table lock is taken FIRST, before the token guard reads,
-- and is held until COMMIT (through the DROP and the ACL restoration). A runtime write still in flight must
-- therefore finish before the lock is granted, so the guard sees a committed token and refuses; if it does not
-- finish within lock_timeout, the rollback fails with nothing changed. A write that starts after the lock waits,
-- then finds no column, so nothing committed is lost. SET and LOCK take no snapshot, so the guard's snapshot is
-- taken after the lock is held, at every isolation level. The Apple-disable prerequisite above still applies.

BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE;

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
