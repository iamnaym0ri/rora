-- PREPARED — NOT APPLIED.
--
-- The daily audience record behind the admin panel's Audience view: new
-- signups, returning and active users, the running total, inactive accounts and
-- the age distribution, one row per UTC day.
--
-- Deliberately unapplied, like every other migration this pass prepared:
-- production migrations are an operator's decision, not a consequence of a
-- code change. Until it is applied the panel says so in those words rather
-- than rendering an empty chart that reads as "no users".
--
-- ─── WHAT THIS TABLE DELIBERATELY DOES NOT HOLD ────────────────────────────
--
-- COUNTS ONLY. No user ids, no per-user activity trail, no session
-- identifiers. A per-user activity log would be a new store of personal data
-- with its own retention and erasure obligations — and with account deletion
-- and legal retention work in flight, adding one for a growth chart would be
-- creating an obligation to answer a question that aggregate counts already
-- answer. Nothing in here identifies anybody.
--
-- Ages are stored as a BAND HISTOGRAM and a mean, never as a list. A band with
-- one person in it is still a band, not that person's birthday.
--
-- ─── WHY SOME COLUMNS ARE NULLABLE AND MUST STAY THAT WAY ──────────────────
--
-- `new_users` and `total_users` derive from account records and can be
-- computed for any past day at any time.
--
-- `active_users`, `returning_users` and `inactive_users` derive from the
-- session store, which is a ROLLING 30-DAY WINDOW that prunes every fifteen
-- minutes. They are only knowable if something recorded them while the
-- sessions were still live. A day before this job started running has no
-- activity figure, and `NULL` is the correct value — `0` would say nobody used
-- the product that day, which is a claim about the platform rather than a
-- measurement of it.
--
-- `activity_recorded` is what lets a reader tell those two apart, and the
-- panel refuses to draw an activity line through days where it is false.
--
-- VERIFY BEFORE APPLYING (memory: never trust an "UNAPPLIED" note; this repo
-- keeps no migration ledger):
--   select to_regclass('public.platform_audience_daily');
--   select column_name, is_nullable from information_schema.columns
--    where table_name = 'platform_audience_daily' order by ordinal_position;

begin;

create table if not exists public.platform_audience_daily (
  day                   date primary key,

  -- Derivable for any past day from account records.
  new_users             integer,
  total_users           integer,

  -- Knowable only if recorded while the sessions were live. NULL is a real
  -- and different answer from 0; see the note above.
  active_users          integer,
  returning_users       integer,
  inactive_users        integer,
  activity_recorded     boolean not null default false,

  -- The threshold this row's inactivity figure was measured against, stored
  -- WITH the row so that changing the threshold later cannot silently
  -- reinterpret history measured under a different one.
  inactive_window_days  integer,

  -- Aggregate only. `age_bands` is a histogram of the form
  -- {"16_17": n, "18_24": n, …}; there is no per-account age anywhere here.
  average_age           numeric(4,1),
  median_age            numeric(4,1),
  age_coverage          numeric(6,4),   -- share of accounts with a usable birthday
  age_bands             jsonb,

  computed_at           timestamptz not null default now(),

  constraint platform_audience_daily_counts_nonnegative check (
    coalesce(new_users, 0)        >= 0 and
    coalesce(total_users, 0)      >= 0 and
    coalesce(active_users, 0)     >= 0 and
    coalesce(returning_users, 0)  >= 0 and
    coalesce(inactive_users, 0)   >= 0
  ),
  -- Returning users are a subset of active ones. A row where more people came
  -- back than were present is a bug in the job, and the database should refuse
  -- to store it rather than let a chart draw it.
  constraint platform_audience_daily_returning_within_active check (
    returning_users is null or active_users is null or returning_users <= active_users
  ),
  constraint platform_audience_daily_coverage_is_a_share check (
    age_coverage is null or (age_coverage >= 0 and age_coverage <= 1)
  ),
  -- A row claiming its activity was recorded must actually carry it.
  constraint platform_audience_daily_activity_flag_is_honest check (
    activity_recorded = false or active_users is not null
  )
);

comment on table public.platform_audience_daily is
  'One row per UTC day of aggregate audience figures for the admin panel. Counts only — no user ids and no per-user activity trail.';
comment on column public.platform_audience_daily.activity_recorded is
  'False means the activity columns were never measured for this day, not that activity was zero. The session store is a rolling 30-day window and cannot answer for days it has forgotten.';
comment on column public.platform_audience_daily.inactive_window_days is
  'The trailing no-activity threshold this row was measured against, kept per row so a later change of threshold cannot reinterpret older rows.';

-- The panel always reads a contiguous range ending near today, and the job
-- reads the most recent row. A descending index on the primary key serves both.
create index if not exists platform_audience_daily_day_desc_idx
  on public.platform_audience_daily (day desc);

-- The job writes with the service role; the browser never reaches this table.
-- (Memory: a new table does not inherit grants in every configuration here.)
grant select, insert, update on public.platform_audience_daily to service_role;

commit;

-- ─── ROLLBACK ───────────────────────────────────────────────────────────────
-- Dropping the table loses the accumulated activity history and NOTHING else:
-- signups, totals and the age distribution can all be recomputed from account
-- records by re-running the job with --backfill. Activity cannot.
--
-- drop index if exists public.platform_audience_daily_day_desc_idx;
-- drop table if exists public.platform_audience_daily;

-- ─── AFTER APPLYING ─────────────────────────────────────────────────────────
--
-- 1. Backfill the history that CAN be recomputed — signups, totals and the age
--    snapshot — so the panel is not a one-day chart on its first morning:
--
--      node scripts/computeAudienceDaily.mjs --backfill --days=365
--
-- 2. Nothing else. The recurring run is in-process: `audienceScheduler.js` is
--    started from the server and refreshes today's row hourly, closing the
--    previous day on the first tick after midnight. No cron is involved,
--    because this codebase has no cron configuration at all — `server.js` says
--    so in those words, and every other recurring job here is a `setInterval`
--    in the same file.
--
--    Set RORA_AUDIENCE_SCHEDULER=false to turn it off.
--
-- The recorder must not be down for more than 30 days: the session store
-- forgets after that, and activity history for a missed day cannot be
-- recovered. Signups, totals and ages can be backfilled at any time.
