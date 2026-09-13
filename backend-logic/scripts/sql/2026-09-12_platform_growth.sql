-- Platform Growth — how many accounts exist, how many were created on each
-- UTC day, and how many are using the service right now.
--
-- COUNTS ONLY, COMPUTED ON READ. Nothing here stores a new row about anyone.
-- Signups and totals are answered from `rora.created_at`, which is complete for
-- every account that exists, so any past day can be asked for at any time and
-- the answer is the record as it stands today (an erased account is purged, so
-- it stops counting everywhere — that is the honest figure, not a defect).
-- Activity is answered from the live session store, reduced INSIDE the
-- database to an account id and a last-activity time; cookies, CSRF material
-- and the serialized user never leave the row.
--
-- This deliberately reads no birthday and keeps no per-user activity history.
-- The paused Audience record (`platform_audience_daily`, the
-- `audience_processing_authority` release) is untouched.
BEGIN;

CREATE INDEX IF NOT EXISTS rora_created_at_idx ON public.rora USING btree (created_at);

CREATE OR REPLACE FUNCTION public.platform_growth_series_v1(p_from date, p_to date)
RETURNS TABLE(day date, new_users integer, total_users integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 366 THEN
    RAISE EXCEPTION 'invalid_range';
  END IF;
  RETURN QUERY
  WITH days AS (
    SELECT d::date AS day FROM generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') AS d
  ), per_day AS (
    SELECT (r.created_at AT TIME ZONE 'UTC')::date AS day, count(*)::int AS n
    FROM rora r
    WHERE r.created_at >= (p_from::timestamp AT TIME ZONE 'UTC')
      AND r.created_at < ((p_to + 1)::timestamp AT TIME ZONE 'UTC')
    GROUP BY 1
  ), before AS (
    SELECT count(*)::int AS n FROM rora r WHERE r.created_at < (p_from::timestamp AT TIME ZONE 'UTC')
  )
  SELECT days.day,
    coalesce(per_day.n, 0) AS new_users,
    (before.n + sum(coalesce(per_day.n, 0)) OVER (ORDER BY days.day))::int AS total_users
  FROM days LEFT JOIN per_day ON per_day.day = days.day CROSS JOIN before
  ORDER BY days.day;
END $$;

CREATE OR REPLACE FUNCTION public.platform_growth_summary_v1()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now timestamptz := clock_timestamp();
  v_today timestamptz := (date_trunc('day', v_now AT TIME ZONE 'UTC')) AT TIME ZONE 'UTC';
  v_accounts jsonb;
  v_channels jsonb;
  v_active jsonb;
  v_deletion integer;
BEGIN
  SELECT jsonb_build_object(
    'total', count(*),
    'newToday', count(*) FILTER (WHERE created_at >= v_today),
    'newYesterday', count(*) FILTER (WHERE created_at >= v_today - interval '1 day' AND created_at < v_today),
    'new7d', count(*) FILTER (WHERE created_at >= v_now - interval '7 days'),
    'prev7d', count(*) FILTER (WHERE created_at >= v_now - interval '14 days' AND created_at < v_now - interval '7 days'),
    'new30d', count(*) FILTER (WHERE created_at >= v_now - interval '30 days'),
    'prev30d', count(*) FILTER (WHERE created_at >= v_now - interval '60 days' AND created_at < v_now - interval '30 days'),
    'firstSignupAt', min(created_at),
    'lastSignupAt', max(created_at)
  ) INTO v_accounts FROM rora;

  SELECT coalesce(jsonb_object_agg(channel, n), '{}'::jsonb) INTO v_channels
  FROM (
    SELECT coalesce(nullif(btrim(created_via), ''), 'unknown') AS channel, count(*)::int AS n
    FROM rora GROUP BY 1
  ) c;

  -- The session row is reduced here to (account id, last activity). Nothing
  -- else in `sess` is read, returned or compared.
  WITH live AS (
    SELECT s.sess->'user'->>'id' AS uid,
      CASE WHEN s.sess->>'lastActivity' ~ '^[0-9]{1,16}$' THEN (s.sess->>'lastActivity')::numeric ELSE NULL END AS at
    FROM session s
    WHERE s.expire > v_now AND (s.sess->'user'->>'id') IS NOT NULL
  )
  SELECT jsonb_build_object(
    'liveSessions', count(*),
    'withSession', count(DISTINCT uid),
    'online15m', count(DISTINCT uid) FILTER (WHERE at >= extract(epoch FROM v_now - interval '15 minutes') * 1000),
    'active24h', count(DISTINCT uid) FILTER (WHERE at >= extract(epoch FROM v_now - interval '24 hours') * 1000),
    'active7d', count(DISTINCT uid) FILTER (WHERE at >= extract(epoch FROM v_now - interval '7 days') * 1000),
    'active30d', count(DISTINCT uid) FILTER (WHERE at >= extract(epoch FROM v_now - interval '30 days') * 1000)
  ) INTO v_active FROM live;

  SELECT count(*)::int INTO v_deletion
  FROM account_deletion_requests WHERE status IN ('pending', 'purging');

  RETURN jsonb_build_object(
    'takenAt', v_now,
    'utcDay', (v_now AT TIME ZONE 'UTC')::date,
    'accounts', v_accounts,
    'channels', v_channels,
    'active', v_active,
    'pendingDeletion', v_deletion,
    'sessionWindowDays', 30
  );
END $$;

REVOKE ALL ON FUNCTION public.platform_growth_series_v1(date, date), public.platform_growth_summary_v1()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_growth_series_v1(date, date), public.platform_growth_summary_v1()
  TO service_role;

COMMIT;
