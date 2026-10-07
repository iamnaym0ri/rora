-- Media safety 06: the release outbox (contract §3.5).
--
-- media_safety_release_v1 (07) inserts exactly one row per admission (unique
-- admission_id) in the release transaction. The API drains it with leased
-- claims and performs the logical-delivery effects once: doorbells,
-- signalUnread, reopenAllSeats, inbox events (idempotency key
-- dm:<message>:<seat>), mentions, activity, an embedding job for posts. Each
-- effect is idempotent per admission; `effects` records which ones finished,
-- so a drainer that crashes half way does not repeat the finished ones.
--
--   delivery: first_delivery (a held message reaches its recipients now),
--             revision (an edited, already-delivered subject is visible again),
--             slot (a profile picture / banner / board cover / visual was installed).
--
-- Functions (service_role):
--   media_safety_claim_release_outbox_v1(p_owner text, p_limit int = 20, p_lease_seconds int = 60)
--     -> SETOF media_safety_release_outbox   (leased, attempts+1)
--   media_safety_record_release_effect_v1(p_id bigint, p_owner text, p_effect text) -> boolean
--   media_safety_complete_release_outbox_v1(p_id bigint, p_owner text) -> boolean
--   media_safety_fail_release_outbox_v1(p_id bigint, p_owner text, p_error text, p_retry_seconds int = 30) -> boolean
--
-- Access: RLS on, service_role SELECT; writes through the functions.
-- Rollback: MEDIA_SAFETY_2026-10-06_06_release_outbox.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_06_release_outbox.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.media_safety_release_outbox (
  id bigserial PRIMARY KEY,
  admission_id uuid NOT NULL REFERENCES public.media_admissions(id) ON DELETE CASCADE,
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  delivery text NOT NULL DEFAULT 'first_delivery' CHECK (delivery IN ('first_delivery','revision','slot')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  lease_owner text CHECK (lease_owner IS NULL OR length(lease_owner) <= 128),
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  effects jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(effects) = 'object'),
  done_at timestamptz,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 200),
  CONSTRAINT media_safety_release_outbox_admission_key UNIQUE (admission_id)
);
CREATE INDEX IF NOT EXISTS media_safety_release_outbox_due_idx ON public.media_safety_release_outbox (available_at, id) WHERE done_at IS NULL;

ALTER TABLE public.media_safety_release_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_safety_release_outbox FROM PUBLIC;
REVOKE ALL ON TABLE public.media_safety_release_outbox FROM anon, authenticated;
GRANT SELECT ON TABLE public.media_safety_release_outbox TO service_role;
REVOKE ALL ON SEQUENCE public.media_safety_release_outbox_id_seq FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.media_safety_release_outbox_id_seq FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.media_safety_claim_release_outbox_v1(p_owner text, p_limit integer DEFAULT 20, p_lease_seconds integer DEFAULT 60)
 RETURNS SETOF public.media_safety_release_outbox LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_owner IS NULL OR length(p_owner) NOT BETWEEN 1 AND 128 THEN RAISE EXCEPTION 'release_outbox_owner_required'; END IF;
  RETURN QUERY WITH due AS (
    SELECT o.id FROM public.media_safety_release_outbox o
     WHERE o.done_at IS NULL AND o.available_at <= clock_timestamp()
       AND (o.lease_until IS NULL OR o.lease_until <= clock_timestamp())
     ORDER BY o.available_at, o.id
     FOR UPDATE SKIP LOCKED
     LIMIT least(greatest(coalesce(p_limit, 20), 1), 100)
  ) UPDATE public.media_safety_release_outbox o
       SET lease_owner = p_owner, attempts = o.attempts + 1,
           lease_until = clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 60), 5), 600))
      FROM due WHERE o.id = due.id
    RETURNING o.*;
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_record_release_effect_v1(p_id bigint, p_owner text, p_effect text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_effect IS NULL OR p_effect !~ '^[a-z][a-z0-9_:.-]{0,79}$' THEN RAISE EXCEPTION 'release_effect_invalid'; END IF;
  UPDATE public.media_safety_release_outbox
     SET effects = effects || jsonb_build_object(p_effect, clock_timestamp())
   WHERE id = p_id AND lease_owner = p_owner AND done_at IS NULL AND lease_until > clock_timestamp()
     AND NOT effects ? p_effect;
  RETURN FOUND OR EXISTS (SELECT 1 FROM public.media_safety_release_outbox WHERE id = p_id AND effects ? p_effect);
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_complete_release_outbox_v1(p_id bigint, p_owner text)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  UPDATE public.media_safety_release_outbox
     SET done_at = clock_timestamp(), lease_owner = NULL, lease_until = NULL, last_error = NULL
   WHERE id = p_id AND lease_owner = p_owner AND done_at IS NULL;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_fail_release_outbox_v1(p_id bigint, p_owner text, p_error text, p_retry_seconds integer DEFAULT 30)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  UPDATE public.media_safety_release_outbox
     SET lease_owner = NULL, lease_until = NULL, last_error = left(coalesce(p_error, 'unknown'), 200),
         available_at = clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_retry_seconds, 30), 1), 3600))
   WHERE id = p_id AND lease_owner = p_owner AND done_at IS NULL;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.media_safety_claim_release_outbox_v1(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_record_release_effect_v1(bigint, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_complete_release_outbox_v1(bigint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_fail_release_outbox_v1(bigint, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_claim_release_outbox_v1(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_record_release_effect_v1(bigint, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_complete_release_outbox_v1(bigint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_fail_release_outbox_v1(bigint, text, text, integer) TO service_role;

COMMIT;
