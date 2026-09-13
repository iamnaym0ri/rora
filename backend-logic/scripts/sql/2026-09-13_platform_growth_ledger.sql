-- Platform Growth — a durable daily ledger of registrations and deletions.
--
-- WHY. The Growth series reconstructs "new accounts per day" from the
-- creation time of the accounts that EXIST TODAY. When an account is erased
-- its row is purged (there is no soft delete), so a chart presented as
-- historical gross signups would quietly lose a point every time somebody
-- leaves. From the baseline recorded here onward, two counters per UTC day
-- are maintained transactionally by triggers on the account table — inside
-- the same transaction as the insert or delete, so a retried signup that never
-- committed is never counted and a committed one is counted exactly once.
--
-- WHAT IT IS NOT. Not a per-user event log: the ledger holds two integers per
-- day and nothing about who. Not a reconstruction of deletions before the
-- baseline: those were never observed, and the series says so instead of
-- inventing them. Not a source of "active" figures: activity stays a bounded
-- estimate from live sessions (see platform_growth_summary_v1).
BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_account_ledger_daily (
  day date PRIMARY KEY,
  registrations integer NOT NULL DEFAULT 0 CHECK (registrations >= 0),
  deletions integer NOT NULL DEFAULT 0 CHECK (deletions >= 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- The dated opening baseline: when reliable measurement began and how many
-- accounts existed at that instant. One row, written once, never rewritten.
CREATE TABLE IF NOT EXISTS public.platform_account_ledger_baseline (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  opening_total integer NOT NULL CHECK (opening_total >= 0),
  note text NOT NULL DEFAULT 'Daily registration and deletion counts are reliable from this instant. Earlier days are reconstructed from surviving accounts only.'
);

ALTER TABLE public.platform_account_ledger_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_account_ledger_baseline ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_account_ledger_daily, public.platform_account_ledger_baseline FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.platform_account_ledger_daily, public.platform_account_ledger_baseline TO service_role;

CREATE OR REPLACE FUNCTION public.platform_account_ledger_count()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_day date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO platform_account_ledger_daily (day, registrations) VALUES (v_day, 1)
    ON CONFLICT (day) DO UPDATE SET registrations = platform_account_ledger_daily.registrations + 1, updated_at = clock_timestamp();
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO platform_account_ledger_daily (day, deletions) VALUES (v_day, 1)
    ON CONFLICT (day) DO UPDATE SET deletions = platform_account_ledger_daily.deletions + 1, updated_at = clock_timestamp();
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS platform_account_ledger_on_insert ON public.rora;
CREATE TRIGGER platform_account_ledger_on_insert AFTER INSERT ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.platform_account_ledger_count();
DROP TRIGGER IF EXISTS platform_account_ledger_on_delete ON public.rora;
CREATE TRIGGER platform_account_ledger_on_delete AFTER DELETE ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.platform_account_ledger_count();

-- Record the baseline exactly once, in the same transaction that arms the
-- triggers, so no registration can fall between the two.
-- (The count is a scalar subquery on purpose: an aggregate in the outer
-- SELECT would still yield one row of 0 when the WHERE is false.)
INSERT INTO public.platform_account_ledger_baseline (opening_total)
SELECT (SELECT count(*)::int FROM public.rora)
WHERE NOT EXISTS (SELECT 1 FROM public.platform_account_ledger_baseline);

-- Series v2: the reconstruction AND the ledger, side by side, per UTC day.
--   new_users      accounts that exist today and were created that day (reconstruction; every day)
--   registrations  committed registrations that day (ledger; NULL before the baseline day)
--   deletions      committed deletions that day (ledger; NULL before the baseline day)
--   total_users    accounts existing at the end of that day, as the record stands today
--   measured       whether the ledger covers that day
CREATE OR REPLACE FUNCTION public.platform_growth_series_v2(p_from date, p_to date)
RETURNS TABLE(day date, new_users integer, registrations integer, deletions integer, total_users integer, measured boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_baseline_day date;
BEGIN
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 366 THEN
    RAISE EXCEPTION 'invalid_range';
  END IF;
  SELECT (started_at AT TIME ZONE 'UTC')::date INTO v_baseline_day FROM platform_account_ledger_baseline;
  RETURN QUERY
  WITH base AS (
    SELECT s.day, s.new_users, s.total_users FROM platform_growth_series_v1(p_from, p_to) s
  )
  SELECT b.day, b.new_users,
    CASE WHEN v_baseline_day IS NOT NULL AND b.day >= v_baseline_day THEN coalesce(l.registrations, 0) ELSE NULL END,
    CASE WHEN v_baseline_day IS NOT NULL AND b.day >= v_baseline_day THEN coalesce(l.deletions, 0) ELSE NULL END,
    b.total_users,
    (v_baseline_day IS NOT NULL AND b.day >= v_baseline_day)
  FROM base b LEFT JOIN platform_account_ledger_daily l ON l.day = b.day
  ORDER BY b.day;
END $$;

CREATE OR REPLACE FUNCTION public.platform_growth_baseline_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT jsonb_build_object('startedAt', started_at, 'day', (started_at AT TIME ZONE 'UTC')::date, 'openingTotal', opening_total, 'note', note)
                     FROM platform_account_ledger_baseline), 'null'::jsonb);
$$;

REVOKE ALL ON FUNCTION public.platform_growth_series_v2(date, date), public.platform_growth_baseline_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_growth_series_v2(date, date), public.platform_growth_baseline_v1() TO service_role;

COMMIT;
