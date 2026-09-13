-- Protected tokens and codes — the database side of
-- `roraArch/contracts/verificationCode.js` and the hashed Verse invite tokens.
--
-- ADDITIVE and compatible with the running code:
--   * verification codes keep their table; the attempt counter gains an
--     atomic bump so two concurrent guesses cannot both read "7" and both
--     write "8". The old read-then-write path still works until the code
--     that calls the function is deployed.
--   * `verse_invites` gains `token_hash` (SHA-256 lookup token, unique) and
--     `token_tail` (the last six characters, what the owner's list shows), and
--     `token` becomes nullable. Old code still inserts and reads `token`; new
--     code inserts the hash and looks up by it, falling back to `token` for
--     rows minted by old code until the post-deployment backfill hashes them.
--   * Existing rows are hashed HERE, in SQL, with the same construction the
--     application uses (`lookupHash(value, "verse_invite")`):
--     base64url( sha256( 'rora-protected-data/v1|verse_invite|' || token ) ).
BEGIN;

CREATE OR REPLACE FUNCTION public.bump_verification_attempt_v1(p_id bigint)
RETURNS TABLE(id bigint, attempts integer, max_attempts integer, consumed_at timestamptz, expires_at timestamptz)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
  UPDATE email_verification_codes e
     SET attempts = e.attempts + 1
   WHERE e.id = p_id
  RETURNING e.id, e.attempts, e.max_attempts, e.consumed_at, e.expires_at;
$$;
REVOKE ALL ON FUNCTION public.bump_verification_attempt_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_verification_attempt_v1(bigint) TO service_role;

ALTER TABLE public.verse_invites ADD COLUMN IF NOT EXISTS token_hash text;
ALTER TABLE public.verse_invites ADD COLUMN IF NOT EXISTS token_tail text;
ALTER TABLE public.verse_invites ALTER COLUMN token DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS verse_invites_token_hash_key ON public.verse_invites (token_hash);
ALTER TABLE public.verse_invites DROP CONSTRAINT IF EXISTS verse_invites_token_or_hash;
ALTER TABLE public.verse_invites ADD CONSTRAINT verse_invites_token_or_hash
  CHECK (token IS NOT NULL OR token_hash IS NOT NULL);

-- Hash what already exists (pgcrypto digest), keep the tail, drop the plaintext.
UPDATE public.verse_invites
   SET token_hash = rtrim(translate(encode(extensions.digest('rora-protected-data/v1|verse_invite|' || token, 'sha256'), 'base64'), '+/', '-_'), '='),
       token_tail = right(token, 6),
       token = NULL
 WHERE token IS NOT NULL AND token_hash IS NULL;

COMMIT;
