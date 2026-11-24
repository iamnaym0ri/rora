-- Release 2.2.19z (owner, 23 Nov 2026: "I want an uptime monitor set up in the admin portal"), migration 68 (forward).
--
-- An uptime checker that runs OUTSIDE Railway and Vercel: a systemd timer on the data VPS (infra/vps/uptime-check.py,
-- every 60 s, 10 s timeout per target). It writes here through `docker exec supabase-db psql -U postgres`, so it keeps
-- recording while Railway is down. The admin portal's Uptime page reads it through the API (service_role).
--
-- What is kept, and when it goes. No personal data: a target key, a time, an HTTP status, a duration, a constant error
-- code. Never a URL (the admin portal's path is concealed), never a response body, never a header.
--   uptime_checks     one row per target per run: target, checked_at, ok, http_status, latency_ms, error_code, is_test.
--                     DELETED 90 days after checked_at (uptime_prune_v1, called by the checker once an hour).
--   uptime_incidents  one row per outage of a target: it OPENS on the second failed check in a row (the two at most
--                     5 minutes apart) and CLOSES on the first passing check after. started_at is the first failed
--                     check, opened_at the second, closed_at the first pass. The alert columns record when the checker's
--                     email (Resend, to the operator address) was accepted. Kept (a few rows a year, nothing personal).
-- Invariants held by the database for any writer: at most one open incident per target (partial unique index); one
-- check per (target, checked_at); an ok check carries no error code and a failed one always does.
-- Functions (SECURITY INVOKER; owner postgres; the checker runs them as postgres):
--   uptime_record_check_v1   insert one check and move its target's incident; returns the transition
--   uptime_alerts_due_v1     incidents whose open or close email is still owed (a TEST incident owes only the open one)
--   uptime_mark_alert_v1     record an accepted email, or count a failed attempt
--   uptime_prune_v1          delete checks older than 90 days, at most 20000 rows a call
--   uptime_overview_v1       the Uptime page: state per target, uptime % 24 h / 7 d / 30 d, hourly and daily response
--                            times, the 50 newest incidents (service_role EXECUTE: the API's runtime identity)
-- Grants: RLS on, no policy, on both tables. service_role holds SELECT on the tables and EXECUTE on uptime_overview_v1
-- only; anon/authenticated/PUBLIC hold nothing. The writer functions are callable by their owner only.
-- No existing table, column, row, index or grant changes.
-- Verify: PLATFORM_SWEEP_2026-11-23_68_uptime_monitor.verify.sql. Rollback: PLATFORM_SWEEP_2026-11-23_68_uptime_monitor.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m68$ BEGIN
  IF to_regclass('public.uptime_checks') IS NOT NULL OR to_regclass('public.uptime_incidents') IS NOT NULL THEN
    RAISE EXCEPTION 'm68_precondition: a migration 68 table exists';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN
       ('uptime_record_check_v1', 'uptime_alerts_due_v1', 'uptime_mark_alert_v1', 'uptime_prune_v1', 'uptime_overview_v1')) THEN
    RAISE EXCEPTION 'm68_precondition: a migration 68 function exists';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'm68_precondition: service_role is missing';
  END IF;
END $m68$;

CREATE TABLE public.uptime_checks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target text NOT NULL CONSTRAINT uptime_checks_target CHECK (target ~ '^[a-z][a-z0-9-]{1,31}$'),
  checked_at timestamptz NOT NULL,
  ok boolean NOT NULL,
  http_status integer CONSTRAINT uptime_checks_http_status CHECK (http_status IS NULL OR http_status BETWEEN 100 AND 599),
  latency_ms integer CONSTRAINT uptime_checks_latency CHECK (latency_ms IS NULL OR latency_ms BETWEEN 0 AND 120000),
  error_code text CONSTRAINT uptime_checks_error_code CHECK (error_code IS NULL OR error_code ~ '^[a-z0-9_]{1,40}$'),
  is_test boolean NOT NULL DEFAULT false,
  -- ok = no error code. Written as two implications, not `ok = (error_code IS NULL)`, so neither side can be NULL.
  CONSTRAINT uptime_checks_shape CHECK ((ok AND error_code IS NULL) OR (NOT ok AND error_code IS NOT NULL))
);
CREATE UNIQUE INDEX uptime_checks_target_time ON public.uptime_checks (target, checked_at);
CREATE INDEX uptime_checks_checked_at ON public.uptime_checks (checked_at);

CREATE TABLE public.uptime_incidents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  target text NOT NULL CONSTRAINT uptime_incidents_target CHECK (target ~ '^[a-z][a-z0-9-]{1,31}$'),
  is_test boolean NOT NULL DEFAULT false,
  started_at timestamptz NOT NULL,
  opened_at timestamptz NOT NULL,
  closed_at timestamptz,
  first_error text NOT NULL CONSTRAINT uptime_incidents_first_error CHECK (first_error ~ '^[a-z0-9_]{1,40}$'),
  last_error text NOT NULL CONSTRAINT uptime_incidents_last_error CHECK (last_error ~ '^[a-z0-9_]{1,40}$'),
  failed_checks integer NOT NULL CONSTRAINT uptime_incidents_failed_checks CHECK (failed_checks >= 2),
  open_alert_sent_at timestamptz,
  close_alert_sent_at timestamptz,
  alert_attempts integer NOT NULL DEFAULT 0 CONSTRAINT uptime_incidents_alert_attempts CHECK (alert_attempts >= 0),
  CONSTRAINT uptime_incidents_order CHECK (opened_at >= started_at AND (closed_at IS NULL OR closed_at >= opened_at)),
  CONSTRAINT uptime_incidents_close_alert CHECK (close_alert_sent_at IS NULL OR closed_at IS NOT NULL)
);
CREATE UNIQUE INDEX uptime_incidents_one_open ON public.uptime_incidents (target) WHERE closed_at IS NULL;
CREATE INDEX uptime_incidents_opened_at ON public.uptime_incidents (opened_at DESC);

ALTER TABLE public.uptime_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uptime_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.uptime_checks, public.uptime_incidents FROM PUBLIC;
REVOKE ALL ON TABLE public.uptime_checks, public.uptime_incidents FROM anon, authenticated, service_role;
GRANT SELECT ON TABLE public.uptime_checks, public.uptime_incidents TO service_role;
REVOKE ALL ON SEQUENCE public.uptime_checks_id_seq, public.uptime_incidents_id_seq FROM PUBLIC, anon, authenticated, service_role;

-- One check. Serialized per target (advisory lock), so two overlapping runs cannot both open an incident.
CREATE FUNCTION public.uptime_record_check_v1(
  p_target text, p_checked_at timestamptz, p_ok boolean, p_http_status integer, p_latency_ms integer,
  p_error_code text, p_is_test boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $fn$
DECLARE
  prev record;
  inc record;
  new_id bigint;
BEGIN
  IF p_target IS NULL OR p_checked_at IS NULL OR p_ok IS NULL THEN RAISE EXCEPTION 'uptime_check_invalid' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rora.uptime:' || p_target, 0));
  SELECT c.ok, c.checked_at, c.error_code INTO prev FROM public.uptime_checks c
   WHERE c.target = p_target AND c.checked_at < p_checked_at ORDER BY c.checked_at DESC LIMIT 1;
  INSERT INTO public.uptime_checks (target, checked_at, ok, http_status, latency_ms, error_code, is_test)
  VALUES (p_target, p_checked_at, p_ok, p_http_status, p_latency_ms, CASE WHEN p_ok THEN NULL ELSE p_error_code END, COALESCE(p_is_test, false))
  ON CONFLICT (target, checked_at) DO NOTHING
  RETURNING id INTO new_id;
  IF new_id IS NULL THEN RETURN jsonb_build_object('recorded', false, 'transition', NULL, 'incidentId', NULL); END IF;

  SELECT i.id INTO inc FROM public.uptime_incidents i WHERE i.target = p_target AND i.closed_at IS NULL FOR UPDATE;
  IF p_ok THEN
    IF inc.id IS NOT NULL THEN
      UPDATE public.uptime_incidents SET closed_at = GREATEST(p_checked_at, opened_at) WHERE id = inc.id;
      RETURN jsonb_build_object('recorded', true, 'transition', 'closed', 'incidentId', inc.id);
    END IF;
    RETURN jsonb_build_object('recorded', true, 'transition', NULL, 'incidentId', NULL);
  END IF;

  IF inc.id IS NOT NULL THEN
    UPDATE public.uptime_incidents SET failed_checks = failed_checks + 1, last_error = p_error_code WHERE id = inc.id;
    RETURN jsonb_build_object('recorded', true, 'transition', NULL, 'incidentId', inc.id);
  END IF;
  -- The second failure in a row opens the incident. "In a row" means the previous check of this target failed and is
  -- at most 5 minutes old: a failure before a long gap in the checker's own runs does not count.
  IF prev.ok IS FALSE AND p_checked_at - prev.checked_at <= interval '5 minutes' THEN
    INSERT INTO public.uptime_incidents (target, is_test, started_at, opened_at, first_error, last_error, failed_checks)
    VALUES (p_target, COALESCE(p_is_test, false), prev.checked_at, p_checked_at, prev.error_code, p_error_code, 2)
    RETURNING id INTO new_id;
    RETURN jsonb_build_object('recorded', true, 'transition', 'opened', 'incidentId', new_id);
  END IF;
  RETURN jsonb_build_object('recorded', true, 'transition', NULL, 'incidentId', NULL);
END;
$fn$;

-- Owed emails. An open incident owes its "down" email; a closed one owes its "back up" email (even when the "down"
-- email never got through, so the operator still hears the outage happened). A TEST incident owes only its "down"
-- email. Retried each run for 2 days, at most 30 attempts.
CREATE FUNCTION public.uptime_alerts_due_v1()
RETURNS TABLE (id bigint, kind text, target text, is_test boolean, started_at timestamptz, opened_at timestamptz,
               closed_at timestamptz, first_error text, last_error text, failed_checks integer, open_alert_sent boolean)
LANGUAGE sql STABLE
SET search_path TO 'pg_catalog', 'public'
AS $fn$
  SELECT i.id,
         CASE WHEN i.closed_at IS NULL THEN 'open' ELSE 'close' END,
         i.target, i.is_test, i.started_at, i.opened_at, i.closed_at, i.first_error, i.last_error, i.failed_checks,
         i.open_alert_sent_at IS NOT NULL
    FROM public.uptime_incidents i
   WHERE i.alert_attempts < 30 AND i.opened_at > now() - interval '2 days'
     AND ((i.closed_at IS NULL AND i.open_alert_sent_at IS NULL)
          OR (i.closed_at IS NOT NULL AND i.close_alert_sent_at IS NULL AND NOT i.is_test))
   ORDER BY i.opened_at, i.id;
$fn$;

CREATE FUNCTION public.uptime_mark_alert_v1(p_id bigint, p_kind text, p_sent boolean)
RETURNS boolean
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $fn$
BEGIN
  IF p_kind NOT IN ('open', 'close') OR p_sent IS NULL THEN RAISE EXCEPTION 'uptime_alert_kind_invalid' USING ERRCODE = '22023'; END IF;
  IF NOT p_sent THEN
    UPDATE public.uptime_incidents SET alert_attempts = alert_attempts + 1 WHERE id = p_id;
  ELSIF p_kind = 'open' THEN
    UPDATE public.uptime_incidents SET open_alert_sent_at = COALESCE(open_alert_sent_at, now()) WHERE id = p_id;
  ELSE
    UPDATE public.uptime_incidents SET close_alert_sent_at = COALESCE(close_alert_sent_at, now()) WHERE id = p_id AND closed_at IS NOT NULL;
  END IF;
  RETURN FOUND;
END;
$fn$;

CREATE FUNCTION public.uptime_prune_v1()
RETURNS integer
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $fn$
DECLARE n integer;
BEGIN
  DELETE FROM public.uptime_checks WHERE id IN (
    SELECT id FROM public.uptime_checks WHERE checked_at < now() - interval '90 days' ORDER BY checked_at LIMIT 20000);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$fn$;

-- The Uptime page. Uptime % = passing checks / checks made in the window; `coverage` = checks made / minutes in the
-- window, so a window the checker did not watch reads as unwatched, never as up. Response times are of passing checks.
CREATE FUNCTION public.uptime_overview_v1()
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path TO 'pg_catalog', 'public'
AS $fn$
  WITH t AS (
    SELECT c.target, bool_or(c.is_test) AS is_test
      FROM public.uptime_checks c WHERE c.checked_at > now() - interval '30 days' GROUP BY c.target
  ), last AS (
    SELECT t.target, l.checked_at, l.ok, l.http_status, l.latency_ms, l.error_code
      FROM t CROSS JOIN LATERAL (SELECT c.checked_at, c.ok, c.http_status, c.latency_ms, c.error_code
                                   FROM public.uptime_checks c WHERE c.target = t.target
                                  ORDER BY c.checked_at DESC LIMIT 1) l
  ), win AS (
    SELECT c.target, w.label, w.minutes,
           count(*) AS checks, count(*) FILTER (WHERE c.ok) AS ok_checks
      FROM (VALUES ('h24', 1440), ('d7', 10080), ('d30', 43200)) AS w(label, minutes)
      JOIN public.uptime_checks c ON c.checked_at > now() - make_interval(mins => w.minutes)
     GROUP BY c.target, w.label, w.minutes
  ), lat AS (
    SELECT c.target,
           percentile_disc(0.5) WITHIN GROUP (ORDER BY c.latency_ms) AS p50,
           percentile_disc(0.95) WITHIN GROUP (ORDER BY c.latency_ms) AS p95
      FROM public.uptime_checks c WHERE c.ok AND c.checked_at > now() - interval '24 hours' GROUP BY c.target
  ), hourly AS (
    SELECT c.target, date_trunc('hour', c.checked_at) AS bucket, count(*) AS checks, count(*) FILTER (WHERE c.ok) AS ok_checks,
           round(avg(c.latency_ms) FILTER (WHERE c.ok))::integer AS avg_ms,
           percentile_disc(0.95) WITHIN GROUP (ORDER BY c.latency_ms) FILTER (WHERE c.ok) AS p95_ms
      FROM public.uptime_checks c WHERE c.checked_at >= date_trunc('hour', now()) - interval '23 hours'
     GROUP BY 1, 2
  ), daily AS (
    SELECT c.target, (c.checked_at AT TIME ZONE 'UTC')::date AS bucket, count(*) AS checks, count(*) FILTER (WHERE c.ok) AS ok_checks,
           round(avg(c.latency_ms) FILTER (WHERE c.ok))::integer AS avg_ms
      FROM public.uptime_checks c WHERE c.checked_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') - interval '29 days') AT TIME ZONE 'UTC'
     GROUP BY 1, 2
  )
  SELECT jsonb_build_object(
    'generatedAt', now(),
    'targets', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'target', t.target, 'isTest', t.is_test,
        'last', (SELECT jsonb_build_object('checkedAt', l.checked_at, 'ok', l.ok, 'httpStatus', l.http_status,
                                           'latencyMs', l.latency_ms, 'errorCode', l.error_code) FROM last l WHERE l.target = t.target),
        'openIncident', (SELECT jsonb_build_object('id', i.id, 'startedAt', i.started_at, 'openedAt', i.opened_at,
                                                   'lastError', i.last_error, 'failedChecks', i.failed_checks)
                           FROM public.uptime_incidents i WHERE i.target = t.target AND i.closed_at IS NULL),
        'uptime', (SELECT jsonb_object_agg(w.label, jsonb_build_object('checks', w.checks, 'okChecks', w.ok_checks,
                                           'minutes', w.minutes)) FROM win w WHERE w.target = t.target),
        'latency24h', (SELECT jsonb_build_object('p50', x.p50, 'p95', x.p95) FROM lat x WHERE x.target = t.target)
      ) ORDER BY t.target) FROM t), '[]'::jsonb),
    'hourly', COALESCE((SELECT jsonb_agg(jsonb_build_object('target', h.target, 'hour', h.bucket, 'checks', h.checks,
        'okChecks', h.ok_checks, 'avgMs', h.avg_ms, 'p95Ms', h.p95_ms) ORDER BY h.bucket, h.target) FROM hourly h), '[]'::jsonb),
    'daily', COALESCE((SELECT jsonb_agg(jsonb_build_object('target', d.target, 'day', d.bucket, 'checks', d.checks,
        'okChecks', d.ok_checks, 'avgMs', d.avg_ms) ORDER BY d.bucket, d.target) FROM daily d), '[]'::jsonb),
    'incidents', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'target', i.target, 'isTest', i.is_test,
        'startedAt', i.started_at, 'openedAt', i.opened_at, 'closedAt', i.closed_at, 'firstError', i.first_error,
        'lastError', i.last_error, 'failedChecks', i.failed_checks, 'openAlertSentAt', i.open_alert_sent_at,
        'closeAlertSentAt', i.close_alert_sent_at) ORDER BY i.opened_at DESC, i.id DESC)
        FROM (SELECT * FROM public.uptime_incidents ORDER BY opened_at DESC, id DESC LIMIT 50) i), '[]'::jsonb)
  );
$fn$;

REVOKE ALL ON FUNCTION public.uptime_record_check_v1(text, timestamptz, boolean, integer, integer, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.uptime_alerts_due_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.uptime_mark_alert_v1(bigint, text, boolean) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.uptime_prune_v1() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.uptime_overview_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.uptime_overview_v1() TO service_role;

COMMENT ON TABLE public.uptime_checks IS 'Uptime checker (data VPS, every 60 s): one row per target per run. No personal data. Deleted after 90 days (uptime_prune_v1). Migration 68.';
COMMENT ON TABLE public.uptime_incidents IS 'Uptime incidents: open on the 2nd failed check in a row, close on the first pass. No personal data. Migration 68.';
COMMIT;
