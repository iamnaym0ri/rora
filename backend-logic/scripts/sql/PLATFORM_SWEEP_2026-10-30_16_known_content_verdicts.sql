-- PLATFORM-SWEEP 16 (CS-6 item 3, PS-SAFE-API-912, P2): pipeline L1 (known-content match / D2-L5) remembers its
-- verdicts by the server's sha256 of the exact bytes, so scanning stays invisible on retries and re-uploads.
--
--   * A KNOWN MATCH is blocked at once: known_content_prior_match_v1 answers whether Rora already sealed
--     exactly these bytes as a match (the evidence table, or a match still waiting in the database fallback;
--     vendor test images never count). The stage then skips the matchers and still runs full match handling
--     for this upload (evidence, suspension, case, alert). The answer is the same generic refusal as any match.
--   * A CLEARANCE is reused for the SAME owner only (as media_screening_results does for pipeline L2: no
--     cross-user existence or timing oracle), only for the same matcher set, and only for a bounded age
--     (the caller asks for at most 7 days; the stage asks for 24 hours). A clearance is void as soon as the
--     same bytes are a known match. Clearances are pruned after 7 days.
--   * Nothing here stores bytes, names or addresses: a digest, a matcher-set label, an owner and a time.
--   * MATCHED PARTS (review R3, iMac #1500): a match found on a PART (a PDF page or image, audio artwork, a video
--     cover) seals the whole original upload as evidence, so its digest is the whole file's. The server's sha256 of
--     every matched part is also indexed: known_content_matched_digests (written by
--     index_known_content_matched_digests_v1 after the match is recorded; the API clears its durable pending copy
--     only after this succeeds) and, until then, the pending operation's p_evidence.matchedSha256s. A prior match
--     is any of the three, so the same bytes are blocked on their own, inside another file, by any owner, and an
--     earlier clearance of them is void. known_content_prior_matches_v1 answers a set of digests at once.
--
-- Grants: the table has RLS on and no grants for anyone; the three functions are EXECUTE for service_role
-- only. Deletion: known_content_clearances.owner_user_id -> rora ON DELETE CASCADE (classified in
-- roraArch/contracts/accountDeletion.js). Evidence rows are untouched (one new partial index on
-- child_safety_known_content_evidence.content_sha256, non-test rows only).
-- Lock and backfill: one new table, one new index (CREATE INDEX IF NOT EXISTS on a small, restricted table),
-- three new functions; no existing function, row or grant changes.
-- Rollback: PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.rollback.sql (drops the functions, the clearance
-- table and the index; the matched-digest index is KEPT, renamed aside, because it records known matches; the
-- evidence is untouched; the stage then scans every upload as before).
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regclass('public.child_safety_known_content_evidence') IS NULL OR to_regclass('public.child_safety_known_content_pending') IS NULL THEN
    RAISE EXCEPTION 'known_content_verdicts prerequisite missing: CHILD-SAFETY-L1 migrations 01 and 04';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS child_safety_known_content_evidence_content_idx
  ON public.child_safety_known_content_evidence (content_sha256) WHERE NOT vendor_test;

CREATE TABLE IF NOT EXISTS public.known_content_clearances (
  owner_user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  sha256 text NOT NULL CONSTRAINT known_content_clearances_sha CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  matchers text NOT NULL CONSTRAINT known_content_clearances_matchers CHECK (matchers ~ '^[a-z0-9_.:@,-]{1,200}$'),
  cleared_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_user_id, sha256, matchers)
);
CREATE INDEX IF NOT EXISTS known_content_clearances_cleared ON public.known_content_clearances (cleared_at);

-- Every matched part's server digest, per evidence row (review R3). Kept as long as the evidence (never pruned
-- here); vendor test matches are recorded with vendor_test and never count. No account reference.
CREATE TABLE IF NOT EXISTS public.known_content_matched_digests (
  evidence_id uuid NOT NULL REFERENCES public.child_safety_known_content_evidence(evidence_id) ON DELETE CASCADE,
  sha256 text NOT NULL CONSTRAINT known_content_matched_digests_sha CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  vendor_test boolean NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (evidence_id, sha256)
);
CREATE INDEX IF NOT EXISTS known_content_matched_digests_sha ON public.known_content_matched_digests (sha256) WHERE NOT vendor_test;
ALTER TABLE public.known_content_matched_digests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.known_content_matched_digests FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.known_content_clearances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.known_content_clearances FROM PUBLIC, anon, authenticated, service_role;

-- Did Rora already seal exactly these bytes as a known match? (Never a vendor test image.)
CREATE OR REPLACE FUNCTION public.known_content_prior_match_v1(p_sha256 text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF coalesce(p_sha256, '') !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'known_content_digest_invalid';
  END IF;
  RETURN EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e WHERE e.content_sha256 = p_sha256 AND NOT e.vendor_test)
      OR EXISTS (SELECT 1 FROM public.known_content_matched_digests d WHERE d.sha256 = p_sha256 AND NOT d.vendor_test)
      OR EXISTS (SELECT 1 FROM public.child_safety_known_content_pending p
                  WHERE NOT p.vendor_test
                    AND (p.operation -> 'p_evidence' ->> 'contentSha256' = p_sha256
                         OR (jsonb_typeof(p.operation -> 'p_evidence' -> 'matchedSha256s') = 'array'
                             AND p.operation -> 'p_evidence' -> 'matchedSha256s' ? p_sha256)));
END $$;

-- The digests of a set that are prior matches (one call for a file and its parts).
CREATE OR REPLACE FUNCTION public.known_content_prior_matches_v1(p_sha256s text[])
 RETURNS SETOF text LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_sha256s IS NULL OR cardinality(p_sha256s) NOT BETWEEN 1 AND 200
     OR EXISTS (SELECT 1 FROM unnest(p_sha256s) d WHERE coalesce(d, '') !~ '^[a-f0-9]{64}$') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'known_content_digest_invalid';
  END IF;
  RETURN QUERY SELECT DISTINCT d FROM unnest(p_sha256s) d WHERE public.known_content_prior_match_v1(d);
END $$;

-- Index the matched parts' digests of a RECORDED match (vendor_test is the evidence row's own). Idempotent.
CREATE OR REPLACE FUNCTION public.index_known_content_matched_digests_v1(p_evidence_id uuid, p_sha256s text[])
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE v_test boolean; n integer;
BEGIN
  IF p_evidence_id IS NULL OR p_sha256s IS NULL OR cardinality(p_sha256s) NOT BETWEEN 1 AND 50
     OR EXISTS (SELECT 1 FROM unnest(p_sha256s) d WHERE coalesce(d, '') !~ '^[a-f0-9]{64}$') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'known_content_digest_invalid';
  END IF;
  SELECT e.vendor_test INTO v_test FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'known_content_evidence_not_recorded'; END IF;
  INSERT INTO public.known_content_matched_digests (evidence_id, sha256, vendor_test)
  SELECT DISTINCT p_evidence_id, d, v_test FROM unnest(p_sha256s) d
  ON CONFLICT (evidence_id, sha256) DO NOTHING;
  SELECT count(*)::int INTO n FROM public.known_content_matched_digests x WHERE x.evidence_id = p_evidence_id AND x.sha256 = ANY (p_sha256s);
  RETURN n;
END $$;

-- The digests this owner already cleared with this matcher set, no older than p_max_age_seconds (at most 7 days),
-- and not known matches since.
CREATE OR REPLACE FUNCTION public.known_content_clearances_v1(p_owner bigint, p_sha256s text[], p_matchers text, p_max_age_seconds integer)
 RETURNS SETOF text LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_owner IS NULL OR p_owner <= 0 OR coalesce(p_matchers, '') !~ '^[a-z0-9_.:@,-]{1,200}$' OR p_sha256s IS NULL
     OR cardinality(p_sha256s) > 200 OR EXISTS (SELECT 1 FROM unnest(p_sha256s) d WHERE coalesce(d, '') !~ '^[a-f0-9]{64}$') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'known_content_clearance_invalid';
  END IF;
  RETURN QUERY
    SELECT c.sha256 FROM public.known_content_clearances c
     WHERE c.owner_user_id = p_owner AND c.matchers = p_matchers AND c.sha256 = ANY (p_sha256s)
       AND c.cleared_at > clock_timestamp() - make_interval(secs => least(greatest(coalesce(p_max_age_seconds, 0), 0), 7 * 86400))
       AND NOT public.known_content_prior_match_v1(c.sha256);
END $$;

-- Record that every matcher in the set answered no_match for these digests (refreshes the time); prunes old rows.
CREATE OR REPLACE FUNCTION public.record_known_content_clearances_v1(p_owner bigint, p_sha256s text[], p_matchers text)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE n integer;
BEGIN
  IF p_owner IS NULL OR p_owner <= 0 OR coalesce(p_matchers, '') !~ '^[a-z0-9_.:@,-]{1,200}$' OR p_sha256s IS NULL
     OR cardinality(p_sha256s) NOT BETWEEN 1 AND 200 OR EXISTS (SELECT 1 FROM unnest(p_sha256s) d WHERE coalesce(d, '') !~ '^[a-f0-9]{64}$') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'known_content_clearance_invalid';
  END IF;
  INSERT INTO public.known_content_clearances AS c (owner_user_id, sha256, matchers)
  SELECT DISTINCT p_owner, d, p_matchers FROM unnest(p_sha256s) d
  ON CONFLICT (owner_user_id, sha256, matchers) DO UPDATE SET cleared_at = clock_timestamp();
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM public.known_content_clearances x WHERE x.ctid IN (
    SELECT y.ctid FROM public.known_content_clearances y WHERE y.cleared_at < clock_timestamp() - interval '7 days' LIMIT 500);
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.known_content_prior_match_v1(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.known_content_clearances_v1(bigint, text[], text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_known_content_clearances_v1(bigint, text[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.known_content_prior_match_v1(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.known_content_clearances_v1(bigint, text[], text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_known_content_clearances_v1(bigint, text[], text) TO service_role;
REVOKE ALL ON FUNCTION public.known_content_prior_matches_v1(text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.index_known_content_matched_digests_v1(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.known_content_prior_matches_v1(text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.index_known_content_matched_digests_v1(uuid, text[]) TO service_role;

COMMIT;
