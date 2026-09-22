-- TRACK B — construction Phase 2 closure
-- Sign in with Apple: somewhere to keep the token revocation needs.
--
-- STATUS: PREPARED, NOT APPLIED. `oauth_identities` is a shared table, so this
-- needs sign-off from both track strategies before anyone runs it. The code
-- that reads and writes this column tolerates its absence: with the migration
-- unapplied, revocation reports `nothing_to_revoke` and the purge proceeds
-- exactly as it does today. Nothing waits on this to ship.
--
-- WHY A COLUMN AND NOT A NEW TABLE. One nullable column on the row that already
-- represents "this account signs in with this provider" keeps the token's
-- lifetime identical to the identity's: the existing purge manifest already
-- lists `oauth_identities` as PURGE, so the token is erased with the account
-- without a second disposition to keep in step. A side table would need its own
-- manifest entry and could outlive the thing it describes.
--
-- WHAT IS STORED. The ciphertext of Apple's refresh token, sealed by
-- `shared/protectedData.js` under purpose `apple-refresh-token` with the row's
-- own `<user_id>:apple` as additional authenticated data, so a ciphertext moved
-- to another row does not open. The plaintext never touches the database, a
-- log, or any client. Google and Discord rows leave it NULL: neither has a
-- revocation obligation of this shape, and storing a credential nothing will
-- use would be a liability with no purpose.

BEGIN;

ALTER TABLE public.oauth_identities
  ADD COLUMN IF NOT EXISTS provider_refresh_token_enc text;

COMMENT ON COLUMN public.oauth_identities.provider_refresh_token_enc IS
  'Sealed provider refresh token, Apple only. Purpose apple-refresh-token, AAD <user_id>:apple. '
  'Used once, at account purge, to call appleid.apple.com/auth/revoke. Never read by a client.';

-- No grant changes. The table keeps exactly the access it has today; the
-- backend reaches it through the service role as it already does.

COMMIT;

-- Rollback, if this is ever withdrawn before it carries data:
--   ALTER TABLE public.oauth_identities DROP COLUMN IF EXISTS provider_refresh_token_enc;
