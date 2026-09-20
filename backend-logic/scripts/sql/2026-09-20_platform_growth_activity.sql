-- Platform Growth — the durable daily record of use, and the Verse series.
--
-- WHY. Growth already answers "how many accounts exist and when did they
-- join": that is recomputable from `rora.created_at` at any time. USE is not.
-- Activity lives in two places that both forget:
--
--   * the session store keeps one `lastActivity` per live session and drops
--     the row thirty idle days later, so it can answer "active in the last
--     week" today and can never answer "what was the active count on the 5th";
--   * `user_verse_activity_events` / `verse_hub_events` / `friend_activity_events`
--     hold one durable row per recorded action, but `scripts/cleanupActivityRetention.js`
--     deletes them after fourteen days.
--
-- So a trend over use cannot be reconstructed after the fact. This is the
-- recorder that makes it possible: one row per UTC day, written nightly, and
-- the day's figures computed from whichever sources still hold that day.
--
-- WHAT IT IS NOT. Not a per-user trail. Every column is an integer count and
-- the table carries no account id, so a day's row says "eleven accounts were
-- active" and can never say which. Nothing here reads a birthday. The paused
-- Audience feature, its table, its RPCs and its legal review are untouched.
--
-- HONESTY. `from_sessions` and `from_events` record what each source
-- contributed to the day, so a day reconstructed from events alone after the
-- fact is visibly different from a day measured while its sessions were live.
-- Activity can only ever undercount: someone who signed out and whose events
-- were pruned leaves no evidence at all.
BEGIN;

CREATE INDEX IF NOT EXISTS verses_created_at_idx ON public.verses (created_at);
CREATE INDEX IF NOT EXISTS user_verse_activity_events_created_at_idx ON public.user_verse_activity_events (created_at);
CREATE INDEX IF NOT EXISTS verse_hub_events_created_at_idx ON public.verse_hub_events (created_at);

CREATE TABLE IF NOT EXISTS public.platform_activity_daily (
  day date PRIMARY KEY,
  -- Distinct accounts with any recorded activity that day.
  active_accounts integer NOT NULL DEFAULT 0 CHECK (active_accounts >= 0),
  -- Of those, the ones that existed before that day: people coming BACK.
  returning_accounts integer NOT NULL DEFAULT 0 CHECK (returning_accounts >= 0),
  -- Of those, the ones that joined that same day.
  new_active_accounts integer NOT NULL DEFAULT 0 CHECK (new_active_accounts >= 0),
  -- Distinct accounts active in the 7 and 30 days ENDING on this day. Stored
  -- rather than derived: a distinct count over a window cannot be recovered
  -- from a column of daily counts, and the sources that could answer it are
  -- deleted within a fortnight.
  active_7d integer NOT NULL DEFAULT 0 CHECK (active_7d >= 0),
  active_30d integer NOT NULL DEFAULT 0 CHECK (active_30d >= 0),
  -- Accounts in existence at the end of that day, as the record stands today.
  accounts_total integer NOT NULL DEFAULT 0 CHECK (accounts_total >= 0),
  -- accounts_total - active_30d, floored at zero.
  inactive_accounts integer NOT NULL DEFAULT 0 CHECK (inactive_accounts >= 0),
  verses_total integer NOT NULL DEFAULT 0 CHECK (verses_total >= 0),
  verses_created integer NOT NULL DEFAULT 0 CHECK (verses_created >= 0),
  -- Recorded product events that day: the traffic figure.
  events integer NOT NULL DEFAULT 0 CHECK (events >= 0),
  -- What each source contributed to `active_accounts` (they overlap).
  from_sessions integer NOT NULL DEFAULT 0 CHECK (from_sessions >= 0),
  from_events integer NOT NULL DEFAULT 0 CHECK (from_events >= 0),
  measured_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.platform_activity_daily ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_activity_daily FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_activity_daily TO service_role;

-- ---------------------------------------------------------------------------
-- One day, computed from whatever still holds it.
--
-- The session store contributes a single day per live session — the day of its
-- last activity — so it speaks loudly about today and says nothing about last
-- month. The event tables carry one row per action and so answer any day they
-- have not yet been pruned from. The active set is the UNION: an account that
-- read without triggering an event is known only to the session, and an
-- account that signed out afterwards is known only to the events.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_activity_day_v1(p_day date)
RETURNS TABLE(
  day date, active_accounts integer, returning_accounts integer, new_active_accounts integer,
  active_7d integer, active_30d integer, accounts_total integer, inactive_accounts integer,
  verses_total integer, verses_created integer, events integer,
  from_sessions integer, from_events integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_start timestamptz := p_day::timestamp AT TIME ZONE 'UTC';
  v_end   timestamptz := (p_day + 1)::timestamp AT TIME ZONE 'UTC';
  v_total integer;
BEGIN
  IF p_day IS NULL THEN RAISE EXCEPTION 'invalid_day'; END IF;

  SELECT count(*)::int INTO v_total FROM rora WHERE created_at < v_end;

  -- Accounts seen, from both sources: the session store contributes the day of
  -- each live session's last activity, the event tables every recorded action.
  RETURN QUERY
  WITH sessions AS (
    -- Guarded inside the projection, not only in the WHERE: a malformed value
    -- must produce NULL, never abort the read with an invalid cast.
    SELECT CASE WHEN s.sess->'user'->>'id' ~ '^[0-9]{1,18}$' THEN (s.sess->'user'->>'id')::bigint END AS uid,
           CASE WHEN s.sess->>'lastActivity' ~ '^[0-9]{1,16}$'
                THEN to_timestamp((s.sess->>'lastActivity')::numeric / 1000) END AS at
    FROM session s
    WHERE s.expire > clock_timestamp()
  ),
  events_all AS (
    SELECT user_id AS uid, created_at AS at FROM user_verse_activity_events
    UNION ALL
    SELECT user_id, created_at FROM verse_hub_events
    UNION ALL
    SELECT actor_user_id, created_at FROM friend_activity_events
  ),
  seen AS (
    SELECT 'session'::text AS src, uid, at FROM sessions WHERE uid IS NOT NULL
    UNION ALL
    SELECT 'event', uid, at FROM events_all WHERE uid IS NOT NULL
  ),
  today_seen AS (
    SELECT DISTINCT uid, src FROM seen WHERE at >= v_start AND at < v_end
  ),
  day_active AS (SELECT DISTINCT uid FROM today_seen)
  SELECT
    p_day,
    (SELECT count(*)::int FROM day_active),
    (SELECT count(*)::int FROM day_active a JOIN rora r ON r.id = a.uid WHERE r.created_at < v_start),
    (SELECT count(*)::int FROM day_active a JOIN rora r ON r.id = a.uid WHERE r.created_at >= v_start AND r.created_at < v_end),
    (SELECT count(DISTINCT uid)::int FROM seen WHERE at >= v_end - interval '7 days' AND at < v_end),
    (SELECT count(DISTINCT uid)::int FROM seen WHERE at >= v_end - interval '30 days' AND at < v_end),
    v_total,
    greatest(v_total - (SELECT count(DISTINCT uid)::int FROM seen WHERE at >= v_end - interval '30 days' AND at < v_end), 0),
    (SELECT count(*)::int FROM verses WHERE created_at < v_end),
    (SELECT count(*)::int FROM verses WHERE created_at >= v_start AND created_at < v_end),
    (SELECT count(*)::int FROM events_all WHERE at >= v_start AND at < v_end),
    (SELECT count(DISTINCT uid)::int FROM today_seen WHERE src = 'session'),
    (SELECT count(DISTINCT uid)::int FROM today_seen WHERE src = 'event');
END $$;

-- ---------------------------------------------------------------------------
-- Write the record for a span of days. Idempotent: a day already written is
-- recomputed and replaced, so re-running after a missed night repairs it with
-- whatever evidence survives (and `from_sessions` will show that less did).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_activity_rollup_v1(p_from date, p_to date)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_day date;
  v_written integer := 0;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN
    RAISE EXCEPTION 'invalid_range';
  END IF;
  v_day := p_from;
  WHILE v_day <= p_to LOOP
    INSERT INTO platform_activity_daily AS t (
      day, active_accounts, returning_accounts, new_active_accounts, active_7d, active_30d,
      accounts_total, inactive_accounts, verses_total, verses_created, events, from_sessions, from_events, measured_at
    )
    SELECT d.day, d.active_accounts, d.returning_accounts, d.new_active_accounts, d.active_7d, d.active_30d,
           d.accounts_total, d.inactive_accounts, d.verses_total, d.verses_created, d.events,
           d.from_sessions, d.from_events, clock_timestamp()
    FROM platform_activity_day_v1(v_day) d
    ON CONFLICT (day) DO UPDATE SET
      active_accounts = excluded.active_accounts,
      returning_accounts = excluded.returning_accounts,
      new_active_accounts = excluded.new_active_accounts,
      -- A window count can only be measured while its evidence lives. Keep the
      -- larger of the two: a later pass with less evidence must not erase a
      -- number that was true when it was taken.
      active_7d = greatest(t.active_7d, excluded.active_7d),
      active_30d = greatest(t.active_30d, excluded.active_30d),
      accounts_total = excluded.accounts_total,
      inactive_accounts = greatest(excluded.accounts_total - greatest(t.active_30d, excluded.active_30d), 0),
      verses_total = excluded.verses_total,
      verses_created = excluded.verses_created,
      events = greatest(t.events, excluded.events),
      from_sessions = greatest(t.from_sessions, excluded.from_sessions),
      from_events = greatest(t.from_events, excluded.from_events),
      measured_at = clock_timestamp();
    v_written := v_written + 1;
    v_day := v_day + 1;
  END LOOP;
  RETURN v_written;
END $$;

-- ---------------------------------------------------------------------------
-- Verses per UTC day, and the running total — the same reconstruction shape
-- the account series uses, over `verses.created_at`.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_growth_verses_v1(p_from date, p_to date)
RETURNS TABLE(day date, new_verses integer, total_verses integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_before integer;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 366 THEN
    RAISE EXCEPTION 'invalid_range';
  END IF;
  SELECT count(*)::int INTO v_before FROM verses WHERE created_at < p_from::timestamp AT TIME ZONE 'UTC';
  RETURN QUERY
  WITH days AS (SELECT generate_series(p_from, p_to, interval '1 day')::date AS day),
  per_day AS (
    SELECT d.day, count(v.id)::int AS n
    FROM days d
    LEFT JOIN verses v ON (v.created_at AT TIME ZONE 'UTC')::date = d.day
    GROUP BY d.day
  )
  SELECT p.day, p.n, (v_before + sum(p.n) OVER (ORDER BY p.day))::int FROM per_day p ORDER BY p.day;
END $$;

-- ---------------------------------------------------------------------------
-- The read behind the screen: today measured live, the stored daily record,
-- and the weekly and monthly shape of both growth and use.
--
-- A calendar week's active count is the 7-day window ENDING on its last stored
-- day, which for a finished week is exactly Monday–Sunday. `days_measured`
-- says how much of the week the recorder actually saw, so a week the nightly
-- job missed reads as incomplete instead of as a decline.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.platform_growth_activity_v1(p_days integer, p_weeks integer, p_months integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_days integer := least(greatest(coalesce(p_days, 30), 1), 400);
  v_weeks integer := least(greatest(coalesce(p_weeks, 8), 1), 53);
  v_months integer := least(greatest(coalesce(p_months, 6), 1), 24);
  v_today date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
  v_live jsonb;
  v_daily jsonb;
  v_weekly jsonb;
  v_monthly jsonb;
  v_verses jsonb;
  v_rollup jsonb;
BEGIN
  SELECT to_jsonb(d) INTO v_live FROM platform_activity_day_v1(v_today) d;

  -- Stored days, with today replaced by the live computation: the recorder
  -- writes tonight, and the screen must be right now.
  WITH stored AS (
    SELECT * FROM platform_activity_daily WHERE day >= v_today - (v_days - 1) AND day < v_today
  ),
  live AS (
    SELECT d.* , clock_timestamp() AS measured_at FROM platform_activity_day_v1(v_today) d
  ),
  merged AS (
    SELECT day, active_accounts, returning_accounts, new_active_accounts, active_7d, active_30d,
           accounts_total, inactive_accounts, verses_total, verses_created, events,
           from_sessions, from_events, measured_at, true AS stored FROM stored
    UNION ALL
    SELECT day, active_accounts, returning_accounts, new_active_accounts, active_7d, active_30d,
           accounts_total, inactive_accounts, verses_total, verses_created, events,
           from_sessions, from_events, measured_at, false FROM live
  )
  SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.day), '[]'::jsonb) INTO v_daily FROM merged m;

  -- Weeks: signups and Verses come from the complete reconstruction, activity
  -- from the recorder. The two are marked apart so the screen can say which
  -- part of a week it actually knows.
  WITH weeks AS (
    SELECT generate_series(
      date_trunc('week', v_today::timestamp) - ((v_weeks - 1) || ' weeks')::interval,
      date_trunc('week', v_today::timestamp), interval '1 week')::date AS week_start
  ),
  spans AS (SELECT week_start, least(week_start + 6, v_today) AS week_end FROM weeks)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'weekStart', s.week_start,
    'weekEnd', s.week_end,
    -- Finished, not merely reached: the week that ends today is still running.
    'complete', s.week_start + 6 < v_today,
    'signups', (SELECT count(*)::int FROM rora r WHERE (r.created_at AT TIME ZONE 'UTC')::date BETWEEN s.week_start AND s.week_end),
    'versesCreated', (SELECT count(*)::int FROM verses v WHERE (v.created_at AT TIME ZONE 'UTC')::date BETWEEN s.week_start AND s.week_end),
    -- Distinct accounts over the 7 days ending with the week — which for a
    -- finished week is exactly Monday to Sunday. Not a sum of daily counts:
    -- that would count one person who came back four times as four people.
    'activeAccounts', CASE WHEN s.week_end = v_today THEN (v_live->>'active_7d')::int
      ELSE (SELECT a.active_7d FROM platform_activity_daily a WHERE a.day <= s.week_end AND a.day >= s.week_start ORDER BY a.day DESC LIMIT 1) END,
    'events', coalesce((SELECT sum(a.events)::int FROM platform_activity_daily a WHERE a.day BETWEEN s.week_start AND s.week_end AND a.day < v_today), 0)
      + CASE WHEN v_today BETWEEN s.week_start AND s.week_end THEN (v_live->>'events')::int ELSE 0 END,
    'daysMeasured', (SELECT count(*)::int FROM platform_activity_daily a WHERE a.day BETWEEN s.week_start AND s.week_end AND a.day < v_today)
      + CASE WHEN v_today BETWEEN s.week_start AND s.week_end THEN 1 ELSE 0 END,
    'daysInSpan', (s.week_end - s.week_start) + 1
  ) ORDER BY s.week_start), '[]'::jsonb) INTO v_weekly FROM spans s;

  WITH months AS (
    SELECT generate_series(
      date_trunc('month', v_today::timestamp) - ((v_months - 1) || ' months')::interval,
      date_trunc('month', v_today::timestamp), interval '1 month')::date AS month_start
  ),
  spans AS (
    SELECT month_start, least((month_start + interval '1 month' - interval '1 day')::date, v_today) AS month_end FROM months
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'monthStart', s.month_start,
    'monthEnd', s.month_end,
    'complete', (s.month_start + interval '1 month' - interval '1 day')::date < v_today,
    'signups', (SELECT count(*)::int FROM rora r WHERE (r.created_at AT TIME ZONE 'UTC')::date BETWEEN s.month_start AND s.month_end),
    'versesCreated', (SELECT count(*)::int FROM verses v WHERE (v.created_at AT TIME ZONE 'UTC')::date BETWEEN s.month_start AND s.month_end),
    'activeAccounts', CASE WHEN s.month_end = v_today THEN (v_live->>'active_30d')::int
      ELSE (SELECT a.active_30d FROM platform_activity_daily a WHERE a.day <= s.month_end AND a.day >= s.month_start ORDER BY a.day DESC LIMIT 1) END,
    'events', coalesce((SELECT sum(a.events)::int FROM platform_activity_daily a WHERE a.day BETWEEN s.month_start AND s.month_end AND a.day < v_today), 0)
      + CASE WHEN v_today BETWEEN s.month_start AND s.month_end THEN (v_live->>'events')::int ELSE 0 END,
    'daysMeasured', (SELECT count(*)::int FROM platform_activity_daily a WHERE a.day BETWEEN s.month_start AND s.month_end AND a.day < v_today)
      + CASE WHEN v_today BETWEEN s.month_start AND s.month_end THEN 1 ELSE 0 END,
    'daysInSpan', (s.month_end - s.month_start) + 1
  ) ORDER BY s.month_start), '[]'::jsonb) INTO v_monthly FROM spans s;

  SELECT jsonb_build_object(
    'total', count(*)::int,
    'firstAt', min(created_at),
    'lastAt', max(created_at),
    'newToday', count(*) FILTER (WHERE (created_at AT TIME ZONE 'UTC')::date = v_today)::int,
    'new7d', count(*) FILTER (WHERE created_at >= clock_timestamp() - interval '7 days')::int,
    'prev7d', count(*) FILTER (WHERE created_at >= clock_timestamp() - interval '14 days' AND created_at < clock_timestamp() - interval '7 days')::int,
    'new30d', count(*) FILTER (WHERE created_at >= clock_timestamp() - interval '30 days')::int,
    'prev30d', count(*) FILTER (WHERE created_at >= clock_timestamp() - interval '60 days' AND created_at < clock_timestamp() - interval '30 days')::int,
    'public', count(*) FILTER (WHERE visibility = 'public')::int,
    'owners', count(DISTINCT owner_user_id)::int
  ) INTO v_verses FROM verses;

  -- The recorder's own health, so a nightly job that stopped is visible as a
  -- gap rather than as a platform that stopped being used.
  SELECT jsonb_build_object(
    'lastDay', max(day),
    'lastRunAt', max(measured_at),
    'daysStored', count(*)::int,
    'firstDay', min(day),
    'missingSinceLastRun', greatest((v_today - 1) - coalesce(max(day), v_today - 1), 0)
  ) INTO v_rollup FROM platform_activity_daily;

  RETURN jsonb_build_object(
    'takenAt', clock_timestamp(),
    'utcDay', v_today,
    'today', v_live,
    'daily', v_daily,
    'weekly', v_weekly,
    'monthly', v_monthly,
    'verses', v_verses,
    'rollup', v_rollup
  );
END $$;

REVOKE ALL ON FUNCTION
  public.platform_activity_day_v1(date),
  public.platform_activity_rollup_v1(date, date),
  public.platform_growth_verses_v1(date, date),
  public.platform_growth_activity_v1(integer, integer, integer)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.platform_activity_day_v1(date),
  public.platform_activity_rollup_v1(date, date),
  public.platform_growth_verses_v1(date, date),
  public.platform_growth_activity_v1(integer, integer, integer)
TO service_role;

COMMIT;
