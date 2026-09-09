-- Additive authority. Collection defaults OFF. Existing measured history is
-- retained privately for assessment, never republished through the new API.
BEGIN;
CREATE TABLE IF NOT EXISTS public.audience_processing_authority (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 purpose_reference text,approved_by text,privacy_document_id text,
 valid_until timestamptz,retention_days integer CHECK(retention_days BETWEEN 1 AND 365),
 epsilon numeric NOT NULL DEFAULT 0.25 CHECK(epsilon>=0.01 AND epsilon<=0.25),
 maximum_releases integer NOT NULL DEFAULT 12 CHECK(maximum_releases BETWEEN 1 AND 12),
 minimum_noisy_population integer NOT NULL DEFAULT 250 CHECK(minimum_noisy_population>=250),
 CHECK(NOT enabled OR coalesce((length(btrim(purpose_reference))>0 AND length(btrim(approved_by))>0 AND privacy_document_id IS NOT NULL
   AND valid_until IS NOT NULL AND retention_days IS NOT NULL),false))
);
INSERT INTO public.audience_processing_authority(singleton) VALUES(true) ON CONFLICT DO NOTHING;
-- This ledger survives output expiry. Reconfiguring a purpose must not reset
-- composition: at most 12 releases, each epsilon <= .25, across all time.
CREATE TABLE IF NOT EXISTS public.audience_release_ledger (
 month date PRIMARY KEY CHECK(extract(day FROM month)=1),
 released_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 epsilon numeric NOT NULL CHECK(epsilon>=0.01 AND epsilon<=0.25),
 purpose_reference text NOT NULL,privacy_document_id text NOT NULL
);
CREATE TABLE IF NOT EXISTS public.audience_protected_snapshots (
 day date PRIMARY KEY,release_month date NOT NULL UNIQUE REFERENCES public.audience_release_ledger(month),
 payload jsonb NOT NULL,expires_at timestamptz NOT NULL
);
ALTER TABLE public.audience_processing_authority ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audience_release_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audience_protected_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audience_processing_authority,public.audience_release_ledger,public.audience_protected_snapshots FROM PUBLIC,anon,authenticated,service_role;
-- Two-sided geometric noise: difference of two geometric draws, using exact
-- integer CSPRNG comparisons. Sensitivity 2 covers replacement of a person's
-- cell. No floating-point addition to confidential counts and no tail cutoff.
CREATE OR REPLACE FUNCTION public.audience_geometric_v1(p_epsilon double precision)
RETURNS bigint LANGUAGE plpgsql VOLATILE SET search_path=public,extensions AS $$
DECLARE bytes bytea; draw bigint; threshold bigint; plus bigint:=0; minus bigint:=0; side integer; i integer;
BEGIN
 IF p_epsilon<0.01 OR p_epsilon>0.25 OR p_epsilon IS NULL THEN RAISE EXCEPTION 'invalid_privacy_budget'; END IF;
 -- Rounding UP makes the continuation probability at least exp(-epsilon/2).
 -- The extra integer covers floating-point rounding of this PUBLIC parameter.
 threshold:=ceil(4294967296.0*exp(-p_epsilon/2))::bigint+1;
 FOR side IN 1..2 LOOP
  LOOP
   bytes:=extensions.gen_random_bytes(4);draw:=0;
   FOR i IN 0..3 LOOP draw:=draw*256+get_byte(bytes,i); END LOOP;
   EXIT WHEN draw>=threshold;
   IF side=1 THEN plus:=plus+1; ELSE minus:=minus+1; END IF;
  END LOOP;
 END LOOP;
 RETURN plus-minus;
END $$;
CREATE OR REPLACE FUNCTION public.audience_authority_status_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('enabled',a.enabled AND a.valid_until>statement_timestamp()
   AND EXISTS(SELECT 1 FROM legal_current_documents c WHERE c.privacy_id=a.privacy_document_id),
 'releaseCadence','monthly','maximumReleases',a.maximum_releases,
 'releasesUsed',(SELECT count(*) FROM audience_release_ledger)) FROM audience_processing_authority a WHERE singleton;
$$;
CREATE OR REPLACE FUNCTION public.release_audience_snapshot_v1(p_day date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE v_month date:=date_trunc('month',p_day)::date; a audience_processing_authority; result jsonb; bands jsonb; total integer; active integer; recent integer; new_count integer; returning_count integer;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('audience-protected-release-v1',0));
 SELECT * INTO a FROM audience_processing_authority WHERE singleton FOR SHARE;
 IF NOT FOUND OR NOT a.enabled OR a.valid_until<=clock_timestamp()
 OR NOT EXISTS(SELECT 1 FROM legal_current_documents c WHERE c.privacy_id=a.privacy_document_id)
 THEN RAISE EXCEPTION 'audience_processing_not_approved'; END IF;
 -- No historic birthday reconstruction, partial live updates or arbitrary
 -- cohort queries. The first collection in a UTC month freezes that month;
 -- the payload retains the actual observation date, never a fictional day 1.
 SELECT payload INTO result FROM audience_protected_snapshots WHERE audience_protected_snapshots.release_month=v_month AND expires_at>clock_timestamp();
 IF FOUND THEN RETURN result; END IF;
 IF EXISTS(SELECT 1 FROM audience_release_ledger WHERE month=v_month) THEN
  RETURN jsonb_build_object('day',p_day,'available',false,'reason','expired_release');
 END IF;
 IF p_day IS NULL OR p_day<>(clock_timestamp() AT TIME ZONE 'UTC')::date THEN
  RETURN jsonb_build_object('day',p_day,'available',false,'reason','monthly_snapshot_not_measured');
 END IF;
 IF (SELECT count(*) FROM audience_release_ledger)>=a.maximum_releases
 OR (SELECT coalesce(sum(epsilon),0) FROM audience_release_ledger)+a.epsilon>3 THEN
  RAISE EXCEPTION 'audience_privacy_budget_exhausted';
 END IF;
 -- Each eligible person contributes to exactly ONE cell. Noise scale 2/epsilon
 -- also covers replacing their cell (L1 sensitivity 2), not just add/remove. Session JSON is
 -- reduced inside the database to ID/lastActivity; credentials, cookies and
 -- other session fields never cross the database boundary.
 WITH eligible AS MATERIALIZED (
  SELECT id,created_at,extract(year FROM age(p_day,birth_date))::int age FROM rora r
  WHERE birth_date IS NOT NULL AND birth_date>='1900-01-01' AND birth_date<=p_day-interval '16 years'
   AND created_at<((p_day+1)::timestamp AT TIME ZONE 'UTC') AND NOT account_is_hidden(id)
   AND NOT EXISTS(SELECT 1 FROM moderation_subject_state m WHERE m.subject_type='user_profile' AND m.subject_id=r.id::text AND m.visibility_state<>'visible')
 ), observed AS MATERIALIZED (
  SELECT e.id,max(CASE WHEN s.sess->>'lastActivity' ~ '^[0-9]{1,16}$'
     THEN (s.sess->>'lastActivity')::numeric ELSE NULL END) at
  FROM eligible e LEFT JOIN session s ON s.sess->'user'->>'id'=e.id::text AND s.expire>clock_timestamp() GROUP BY e.id
 ), people AS (
  SELECT CASE WHEN e.created_at>=(p_day::timestamp AT TIME ZONE 'UTC') THEN 1 ELSE 0 END fresh,
   CASE WHEN o.at>=extract(epoch FROM p_day::timestamp AT TIME ZONE 'UTC')*1000 AND o.at<=extract(epoch FROM clock_timestamp())*1000 THEN 2
    WHEN o.at>=extract(epoch FROM (p_day::timestamp AT TIME ZONE 'UTC')-interval '30 days')*1000 AND o.at<=extract(epoch FROM clock_timestamp())*1000 THEN 1 ELSE 0 END activity,
   CASE WHEN e.age<=17 THEN '16_17' WHEN e.age<=24 THEN '18_24' WHEN e.age<=34 THEN '25_34'
    WHEN e.age<=44 THEN '35_44' WHEN e.age<=54 THEN '45_54' ELSE '55_plus' END band FROM eligible e JOIN observed o USING(id)
 ), cells AS (
  SELECT f fresh,v activity,b band,(SELECT count(*) FROM people p WHERE p.fresh=f AND p.activity=v AND p.band=b)::int n
  FROM generate_series(0,1) f CROSS JOIN generate_series(0,2) v CROSS JOIN unnest(ARRAY['16_17','18_24','25_34','35_44','45_54','55_plus']) b
 ), noisy AS MATERIALIZED (
  SELECT fresh,activity,band,greatest(0,n+audience_geometric_v1(a.epsilon::double precision))::int n FROM cells
 ), grouped AS (SELECT band,sum(n)::int n FROM noisy GROUP BY band)
 SELECT (SELECT sum(n)::int FROM noisy),(SELECT coalesce(sum(n),0)::int FROM noisy WHERE activity=2),
  (SELECT coalesce(sum(n),0)::int FROM noisy WHERE activity>=1),(SELECT coalesce(sum(n),0)::int FROM noisy WHERE fresh=1),
  (SELECT coalesce(sum(n),0)::int FROM noisy WHERE fresh=0 AND activity=2),
  (SELECT jsonb_object_agg(band,n) FROM grouped) INTO total,active,recent,new_count,returning_count,bands;
 -- Suppression uses ONLY the already-noised vector; no exact threshold or
 -- complementary exact total is revealed alongside it. Suppressed releases
 -- consume their budget too, including repeated empty/population probes.
 result:=CASE WHEN total<a.minimum_noisy_population THEN jsonb_build_object('day',p_day,'available',false,'reason','protected_small_population')
 ELSE jsonb_build_object('day',p_day,'available',true,'approximate',true,'new_users',new_count,'total_users',total,
  'active_users',active,'returning_users',returning_count,'inactive_users',total-recent,'age_bands',bands,
  'average_age',NULL,'median_age',NULL,'age_coverage',NULL,'activity_recorded',true,
  'inactive_window_days',30,'population','currently eligible surviving accounts','measurement','last observed session activity') END;
 INSERT INTO audience_release_ledger(month,epsilon,purpose_reference,privacy_document_id) VALUES(v_month,a.epsilon,a.purpose_reference,a.privacy_document_id);
 INSERT INTO audience_protected_snapshots(day,release_month,payload,expires_at) VALUES(p_day,v_month,result,clock_timestamp()+make_interval(days=>a.retention_days));
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.read_audience_snapshots_v1(p_from date,p_to date)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>365 THEN RAISE EXCEPTION 'invalid_range'; END IF;
 IF (audience_authority_status_v1()->>'enabled')::boolean IS DISTINCT FROM true THEN RETURN; END IF;
 RETURN QUERY SELECT payload FROM audience_protected_snapshots WHERE day BETWEEN p_from AND p_to AND expires_at>statement_timestamp() ORDER BY day;
END $$;
CREATE OR REPLACE FUNCTION public.prune_audience_snapshots_v1()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
 DELETE FROM audience_protected_snapshots WHERE expires_at<=clock_timestamp();GET DIAGNOSTICS n=ROW_COUNT;RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.audience_geometric_v1(double precision),public.audience_authority_status_v1(),public.release_audience_snapshot_v1(date),public.read_audience_snapshots_v1(date,date),public.prune_audience_snapshots_v1() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.audience_authority_status_v1(),public.release_audience_snapshot_v1(date),public.read_audience_snapshots_v1(date,date),public.prune_audience_snapshots_v1() TO service_role;
COMMIT;
