-- W-10 / PS-FUNC-API-073: durable provenance for configured-provider GIFs.
-- PREPARED for the owner's 2.2.5 grant; applied/proven on disposable PostgreSQL.
-- Sensitive: adds evidence used by a later media-policy consumer. It does NOT
-- change admission, byte authority, release functions or existing grants/rows.
-- The service-only recorder trusts the API's by-ID provider verification, then
-- independently binds that assertion to the owned stored stage and a real,
-- same-owner/same-matcher L1 clearance. No client can call it or write the table.
-- Eligibility lasts at most 24h from L1; the existing cleanup worker prunes
-- these non-evidence metadata rows after seven days. Account/stage deletion
-- cascades; legal evidence and known matches remain in their existing stores.
-- Locks: new-table DDL; recorder locks its one stage against cleanup/finalize.
-- No backfill. Deploy this before source that records provider GIF imports.
-- Rollback keeps all rows, disables recorder/reader and retains pruning. Roll
-- API back first; ordinary admission remains the fallback, never an exemption.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $$ BEGIN
  IF to_regclass('public.media_upload_stages') IS NULL
     OR to_regclass('public.known_content_clearances') IS NULL
     OR to_regprocedure('public.known_content_prior_match_v1(text)') IS NULL
     OR to_regprocedure('public.media_account_unavailable_v1(bigint)') IS NULL THEN
    RAISE EXCEPTION 'provider_gif_prerequisite_missing';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.provider_gif_clearances (
  stage_id uuid PRIMARY KEY REFERENCES public.media_upload_stages(id) ON DELETE CASCADE,
  owner_user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider = 'giphy'),
  provider_id text NOT NULL CHECK (provider_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  mime_type text NOT NULL CHECK (mime_type IN ('image/gif','image/webp')),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 12582912),
  matchers text NOT NULL CHECK (matchers ~ '^v1:[a-z0-9_.@-]+(,[a-z0-9_.@-]+)*$' AND length(matchers) <= 200),
  cleared_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at = cleared_at + interval '24 hours'),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMENT ON TABLE public.provider_gif_clearances IS
  'W-10 provider identity bound to exact stored bytes/owner after L1; no media, URL, suitability verdict or publication authority. Eligible at most 24h; metadata pruned after 7 days.';
CREATE INDEX IF NOT EXISTS provider_gif_clearances_expiry ON public.provider_gif_clearances(expires_at);
ALTER TABLE public.provider_gif_clearances ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.provider_gif_clearances FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_provider_gif_clearance_v1(
  p_stage uuid, p_owner bigint, p_provider text, p_provider_id text,
  p_source_sha256 text, p_sha256 text, p_matchers text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $$
DECLARE s public.media_upload_stages; c public.provider_gif_clearances; cleared timestamptz;
BEGIN
  IF p_stage IS NULL OR p_owner IS NULL OR p_owner <= 0
     OR p_provider IS DISTINCT FROM 'giphy' OR coalesce(p_provider_id,'') !~ '^[A-Za-z0-9_-]{1,100}$'
     OR coalesce(p_source_sha256,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_sha256,'') !~ '^[a-f0-9]{64}$'
     OR coalesce(p_matchers,'') !~ '^v1:[a-z0-9_.@-]+(,[a-z0-9_.@-]+)*$' OR length(p_matchers)>200 THEN
    RAISE EXCEPTION 'provider_gif_clearance_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO s FROM public.media_upload_stages WHERE id=p_stage FOR UPDATE;
  IF NOT FOUND OR s.owner_user_id IS DISTINCT FROM p_owner OR s.authority IS DISTINCT FROM 'owned'
     OR s.sha256 IS DISTINCT FROM p_sha256 OR s.mime_type NOT IN ('image/gif','image/webp')
     OR s.size_bytes NOT BETWEEN 1 AND 12582912 OR s.status NOT IN ('stored','published')
     OR (s.status='stored' AND s.expires_at <= clock_timestamp())
     OR public.media_account_unavailable_v1(p_owner) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'provider_gif_stage_unavailable' USING ERRCODE='P0001';
  END IF;
  SELECT k.cleared_at INTO cleared FROM public.known_content_clearances k
    WHERE k.owner_user_id=p_owner AND k.sha256=p_source_sha256 AND k.matchers=p_matchers
      AND k.cleared_at > clock_timestamp()-interval '24 hours' AND k.cleared_at <= clock_timestamp();
  IF cleared IS NULL OR public.known_content_prior_match_v1(p_source_sha256) IS DISTINCT FROM false
                     OR public.known_content_prior_match_v1(p_sha256) IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'provider_gif_l1_unavailable' USING ERRCODE='P0001';
  END IF;
  SELECT * INTO c FROM public.provider_gif_clearances WHERE stage_id=p_stage;
  IF FOUND AND (c.owner_user_id IS DISTINCT FROM p_owner OR c.provider IS DISTINCT FROM p_provider
    OR c.provider_id IS DISTINCT FROM p_provider_id OR c.source_sha256 IS DISTINCT FROM p_source_sha256
    OR c.sha256 IS DISTINCT FROM p_sha256 OR c.mime_type IS DISTINCT FROM s.mime_type
    OR c.size_bytes IS DISTINCT FROM s.size_bytes OR c.matchers IS DISTINCT FROM p_matchers) THEN
    RAISE EXCEPTION 'provider_gif_clearance_conflict' USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.provider_gif_clearances(stage_id,owner_user_id,provider,provider_id,
    source_sha256,sha256,mime_type,size_bytes,matchers,cleared_at,expires_at)
  VALUES(p_stage,p_owner,p_provider,p_provider_id,p_source_sha256,p_sha256,s.mime_type,s.size_bytes,
    p_matchers,cleared,cleared+interval '24 hours')
  ON CONFLICT(stage_id) DO UPDATE SET cleared_at=EXCLUDED.cleared_at,expires_at=EXCLUDED.expires_at;
  RETURN true;
END $$;

-- Capability reader for the later admission consumer. Matching every binding
-- prevents forged API metadata or a different stage/owner reusing the proof.
CREATE OR REPLACE FUNCTION public.provider_gif_clearance_v1(p_stage uuid,p_owner bigint,p_sha256 text,p_matchers text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $$
  SELECT EXISTS(SELECT 1 FROM public.provider_gif_clearances c
    JOIN public.media_upload_stages s ON s.id=c.stage_id
    WHERE c.stage_id=p_stage AND c.owner_user_id=p_owner AND s.owner_user_id=p_owner
      AND c.sha256=p_sha256 AND s.sha256=c.sha256 AND c.matchers=p_matchers
      AND s.mime_type=c.mime_type AND s.size_bytes=c.size_bytes AND s.authority='owned'
      AND s.status IN ('stored','published') AND (s.status='published' OR s.expires_at>clock_timestamp())
      AND c.expires_at>clock_timestamp() AND NOT public.media_account_unavailable_v1(p_owner)
      AND NOT public.known_content_prior_match_v1(c.source_sha256)
      AND NOT public.known_content_prior_match_v1(c.sha256))
$$;

CREATE OR REPLACE FUNCTION public.prune_provider_gif_clearances_v1()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $$ DECLARE n integer; BEGIN
  WITH stale AS (SELECT stage_id FROM public.provider_gif_clearances
    WHERE cleared_at<clock_timestamp()-interval '7 days' ORDER BY expires_at LIMIT 200 FOR UPDATE SKIP LOCKED)
  DELETE FROM public.provider_gif_clearances c USING stale s WHERE c.stage_id=s.stage_id;
  GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.record_provider_gif_clearance_v1(uuid,bigint,text,text,text,text,text),
  public.provider_gif_clearance_v1(uuid,bigint,text,text),public.prune_provider_gif_clearances_v1()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_provider_gif_clearance_v1(uuid,bigint,text,text,text,text,text),
  public.provider_gif_clearance_v1(uuid,bigint,text,text),public.prune_provider_gif_clearances_v1() TO service_role;
COMMIT;
