-- Pin verse_feed_candidates_v1 (and its plpgsql dispatcher) to a custom plan.
--
-- WHY
--
-- verse_feed_candidates_v1 takes 18 parameters, most of them optional, and its
-- body is a lattice of `p_x IS NULL OR ...` branches: p_verse_id, p_exclude_ids,
-- p_min_score, p_content_family, p_followed_subaccount_ids, the cursor pair.
-- With actual values the planner prunes those branches; with a GENERIC plan it
-- cannot, because it does not know which parameters are NULL.
--
-- PostgreSQL's default `plan_cache_mode = auto` builds a custom plan for the
-- first five executions of a cached statement, then tries a generic one and
-- keeps it if its ESTIMATED cost is no worse. Here the estimate is wrong: the
-- generic plan is chosen and is measurably slower.
--
-- Measured live on the OVH production database, `for_you` mode, limit 30,
-- candidate budget 200, server-side Execution Time:
--
--   plan_cache_mode = auto           37, 24, 25, 25, 26, 74, 66, 62   ms
--                                     ^ generic plan takes over here ^
--   plan_cache_mode = force_custom   24, 25, 25, 26, 26, 25, 27, 25   ms
--
-- The step is reproducible, survives ANALYZE, appears on a direct connection as
-- well as through Supavisor, and is not present on managed Supabase — which is
-- why the first cross-plane comparison read as an "OVH regression". It is not a
-- host difference; it is a plan-cache threshold that the managed measurement
-- never crossed because it only ran three samples per shape.
--
-- SCOPE
--
-- Set on the functions rather than the database. Re-planning every call costs
-- roughly 1-2 ms of planning time, which is worth paying for these two and is
-- NOT worth imposing on every statement in the system.
--
-- ROLLBACK
--
--   ALTER FUNCTION public.verse_feed_candidates_v1(integer, integer, text, text, text, integer, integer, vector, text, bigint, bigint[], double precision, bigint, double precision, integer, integer, integer[], text) RESET plan_cache_mode;
--   ALTER FUNCTION public._vfc_candidates(text, text, text, vector, integer, bigint, integer, integer) RESET plan_cache_mode;

DO $$
DECLARE
  fn record;
  n integer := 0;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace ns ON ns.oid = p.pronamespace
    WHERE ns.nspname = 'public'
      AND p.proname IN ('verse_feed_candidates_v1', '_vfc_candidates')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET plan_cache_mode = force_custom_plan', fn.sig);
    n := n + 1;
    RAISE NOTICE 'pinned custom plan: %', fn.sig;
  END LOOP;

  IF n = 0 THEN
    RAISE EXCEPTION 'no candidate functions found — refusing to report success';
  END IF;
  RAISE NOTICE 'plan_cache_mode pinned on % function(s)', n;
END $$;
