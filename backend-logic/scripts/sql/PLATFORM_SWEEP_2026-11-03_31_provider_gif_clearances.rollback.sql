-- Data-preserving rollback: retains the table, FKs, RLS and all provenance.
-- Disable consumers/writer, retain bounded expiry pruning. No DROP or DELETE.
-- Roll API back first. Reapply migration 31 to re-enable after review.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;
CREATE OR REPLACE FUNCTION public.record_provider_gif_clearance_v1(
  p_stage uuid,p_owner bigint,p_provider text,p_provider_id text,p_source_sha256 text,p_sha256 text,p_matchers text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $$ BEGIN RAISE EXCEPTION 'provider_gif_clearance_disabled' USING ERRCODE='P0001'; END $$;
CREATE OR REPLACE FUNCTION public.provider_gif_clearance_v1(p_stage uuid,p_owner bigint,p_sha256 text,p_matchers text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog','public'
AS $$ SELECT false $$;
COMMIT;
