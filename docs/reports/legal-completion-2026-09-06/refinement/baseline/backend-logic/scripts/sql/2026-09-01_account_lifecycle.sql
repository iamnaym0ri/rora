-- Account lifecycle expansion: voluntary deactivation, force-deletion metadata,
-- durable Verse dormancy, and lifecycle feedback retention.
--
-- This is intentionally a reviewed migration rather than an eager startup
-- mutation: account and ownership state are high-impact data.

ALTER TABLE public.account_deletion_requests
  ADD COLUMN IF NOT EXISTS reason_code text,
  ADD COLUMN IF NOT EXISTS additional_info text,
  ADD COLUMN IF NOT EXISTS forced boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.account_deactivation_requests (
  id              bigserial PRIMARY KEY,
  user_id         bigint,
  status          text NOT NULL DEFAULT 'active',
  deactivated_at  timestamptz NOT NULL DEFAULT now(),
  reactivate_after timestamptz NOT NULL,
  reactivated_at  timestamptz,
  reason_code     text NOT NULL,
  additional_info text,
  forced          boolean NOT NULL DEFAULT false,
  plan_snapshot   jsonb NOT NULL DEFAULT '{}'::jsonb,
  requested_from  text,
  CONSTRAINT account_deactivation_status_check
    CHECK (status IN ('active', 'reactivated'))
);

CREATE UNIQUE INDEX IF NOT EXISTS account_deactivation_one_active
  ON public.account_deactivation_requests (user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS account_deactivation_due
  ON public.account_deactivation_requests (reactivate_after)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.verse_dormancy_records (
  id             bigserial PRIMARY KEY,
  verse_id       bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  owner_user_id  bigint,
  lifecycle_kind text NOT NULL,
  prior_status   text NOT NULL,
  started_at     timestamptz NOT NULL DEFAULT now(),
  restore_after  timestamptz,
  resolved_at    timestamptz,
  resolution     text,
  metadata       jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT verse_dormancy_kind_check
    CHECK (lifecycle_kind IN ('deactivation', 'deletion')),
  CONSTRAINT verse_dormancy_resolution_check
    CHECK (resolution IS NULL OR resolution IN ('reactivated', 'deletion_cancelled', 'owner_deleted'))
);

CREATE UNIQUE INDEX IF NOT EXISTS verse_dormancy_one_live_record
  ON public.verse_dormancy_records (verse_id)
  WHERE resolved_at IS NULL;

CREATE INDEX IF NOT EXISTS verse_dormancy_owner_live
  ON public.verse_dormancy_records (owner_user_id, lifecycle_kind)
  WHERE resolved_at IS NULL;

-- A single transaction records the prior state and hides every owned Verse.
CREATE OR REPLACE FUNCTION public.begin_account_verse_dormancy(
  p_user_id bigint,
  p_kind text,
  p_restore_after timestamptz DEFAULT NULL
) RETURNS SETOF public.verse_dormancy_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_kind NOT IN ('deactivation', 'deletion') THEN
    RAISE EXCEPTION 'invalid lifecycle kind';
  END IF;

  INSERT INTO public.verse_dormancy_records (
    verse_id, owner_user_id, lifecycle_kind, prior_status, restore_after
  )
  SELECT v.verse_id, p_user_id, p_kind, v.status, p_restore_after
  FROM public.verses v
  WHERE v.owner_user_id = p_user_id
    AND v.status <> 'discarded'
  ON CONFLICT (verse_id) WHERE resolved_at IS NULL DO NOTHING;

  UPDATE public.verses
  SET status = 'dormant'
  WHERE owner_user_id = p_user_id
    AND status <> 'discarded';

  RETURN QUERY
  SELECT d.*
  FROM public.verse_dormancy_records d
  WHERE d.owner_user_id = p_user_id
    AND d.lifecycle_kind = p_kind
    AND d.resolved_at IS NULL;
END;
$$;

-- Restore exactly what was active/archived before the lifecycle action.
CREATE OR REPLACE FUNCTION public.restore_account_verse_dormancy(
  p_user_id bigint,
  p_kind text,
  p_resolution text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE restored integer := 0;
BEGIN
  UPDATE public.verses v
  SET status = d.prior_status
  FROM public.verse_dormancy_records d
  WHERE d.verse_id = v.verse_id
    AND d.owner_user_id = p_user_id
    AND d.lifecycle_kind = p_kind
    AND d.resolved_at IS NULL
    AND v.owner_user_id = p_user_id;
  GET DIAGNOSTICS restored = ROW_COUNT;

  UPDATE public.verse_dormancy_records
  SET resolved_at = now(), resolution = p_resolution
  WHERE owner_user_id = p_user_id
    AND lifecycle_kind = p_kind
    AND resolved_at IS NULL;

  RETURN restored;
END;
$$;

-- On final deletion the Verse remains dormant and readable as a preview, but
-- no longer points at an account row that is about to be erased.
CREATE OR REPLACE FUNCTION public.finalize_deleted_owner_verses(p_user_id bigint)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE detached integer := 0;
BEGIN
  -- Ownership changes fire the profile-publication identity trigger. Remove
  -- these rows first, exactly as the explicit handover path does, so detaching
  -- the deleted owner cannot be rejected as an immutable publication update.
  DELETE FROM public.profile_verse_publications p
  USING public.verse_dormancy_records d
  WHERE p.verse_id = d.verse_id
    AND d.owner_user_id = p_user_id
    AND d.lifecycle_kind = 'deletion'
    AND d.resolved_at IS NULL;

  UPDATE public.verses v
  SET owner_user_id = NULL, status = 'dormant'
  FROM public.verse_dormancy_records d
  WHERE d.verse_id = v.verse_id
    AND d.owner_user_id = p_user_id
    AND d.lifecycle_kind = 'deletion'
    AND d.resolved_at IS NULL;
  GET DIAGNOSTICS detached = ROW_COUNT;

  UPDATE public.verse_dormancy_records
  SET owner_user_id = NULL,
      resolved_at = now(),
      resolution = 'owner_deleted'
  WHERE owner_user_id = p_user_id
    AND lifecycle_kind = 'deletion'
    AND resolved_at IS NULL;

  RETURN detached;
END;
$$;

ALTER TABLE public.account_deactivation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_deactivation_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.verse_dormancy_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_dormancy_records FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.account_deactivation_requests FROM anon, authenticated;
REVOKE ALL ON public.verse_dormancy_records FROM anon, authenticated;
GRANT ALL ON public.account_deactivation_requests TO service_role;
GRANT ALL ON public.verse_dormancy_records TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.account_deactivation_requests_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.verse_dormancy_records_id_seq TO service_role;
REVOKE ALL ON FUNCTION public.begin_account_verse_dormancy(bigint, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.restore_account_verse_dormancy(bigint, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_deleted_owner_verses(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_account_verse_dormancy(bigint, text, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.restore_account_verse_dormancy(bigint, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_deleted_owner_verses(bigint) TO service_role;

-- Lifecycle reasons must outlive an erased account so admins can identify
-- trends. The reporter id is detached by the deletion manifest.
ALTER TABLE public.feedback_submissions ALTER COLUMN reporter_user_id DROP NOT NULL;

-- Verification:
-- SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
-- WHERE oid IN ('public.account_deactivation_requests'::regclass,
--               'public.verse_dormancy_records'::regclass);
