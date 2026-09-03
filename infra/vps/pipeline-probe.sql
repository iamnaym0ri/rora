-- Rora data-pipeline probe — runs against whichever database psql is pointed at.
--
--   infra/vps/rsql.sh < infra/vps/pipeline-probe.sql          (OVH, over the tailnet)
--
-- Correctness only. For latency use the separate shape benchmark; timing inside
-- a single statement is not measurable this way, because two clock_timestamp()
-- calls in one query evaluate together and always report 0 ms.
--
-- 14 checks. Any FAIL is a real defect, not a threshold to be re-tuned.

\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned
\timing off

SELECT id AS aes_id, slug FROM verses WHERE slug='aesthetics' \gset
SELECT id AS sub_id FROM verse_sub_accounts WHERE versetype='aesthetics' AND verse_id IS NULL LIMIT 1 \gset
SELECT user_id AS uid FROM verse_sub_accounts WHERE id=:sub_id \gset
SELECT id AS pid FROM rora_posts WHERE verse_type='aesthetics' ORDER BY id DESC LIMIT 1 \gset

\echo == context ==
SELECT '  verse=' || :aes_id || '  subaccount=' || :sub_id || '  user=' || :uid || '  post=' || :pid;

\echo
\echo == 1. predefined scoping (the empty-feed bug) ==
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'for_you',p_verse_id=>NULL,p_limit=>30,p_candidate_budget=>200))
SELECT CASE WHEN r.n>=20 THEN '  PASS' ELSE '  FAIL' END || '  for_you p_verse_id=NULL (correct)   rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'for_you',p_verse_id=>'1',p_limit=>30,p_candidate_budget=>200))
SELECT CASE WHEN r.n<5 THEN '  PASS' ELSE '  FAIL' END || '  for_you p_verse_id=''1'' (the old bug) rows=' || r.n FROM r;

\echo
\echo == 2. modes + filter relevance ==
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'latest',p_verse_id=>NULL,p_limit=>12,p_candidate_budget=>200))
SELECT CASE WHEN r.n>=8 THEN '  PASS' ELSE '  FAIL' END || '  mode=latest                        rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'aesthetic',p_verse_id=>NULL,p_seed_key=>'goth',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26))
SELECT CASE WHEN r.n>=8 THEN '  PASS' ELSE '  FAIL' END || '  aesthetic filter goth              rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'aesthetic',p_verse_id=>NULL,p_seed_key=>'old_money',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26))
SELECT CASE WHEN r.n=0 THEN '  PASS' ELSE '  FAIL' END || '  aesthetic filter old_money (empty) rows=' || r.n FROM r;
WITH s AS (SELECT similarity sim, row_number() OVER () rn FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'aesthetic',p_verse_id=>NULL,p_seed_key=>'goth',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26)),
     b AS (SELECT count(*) bad FROM s a JOIN s c ON c.rn=a.rn+1 WHERE c.sim > a.sim + 1e-9)
SELECT CASE WHEN b.bad=0 THEN '  PASS' ELSE '  FAIL' END || '  filter ordered most-matching-first  inversions=' || b.bad FROM b;

\echo
\echo == 3. Post Focus + related ==
WITH r AS (SELECT count(*) n FROM verse_post_detail_v1(:pid,:'uid','aesthetics',NULL))
SELECT CASE WHEN r.n=1 THEN '  PASS' ELSE '  FAIL' END || '  verse_post_detail_v1 by identity   rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'related',p_verse_id=>NULL,p_seed_post_id=>:pid,p_limit=>24,p_candidate_budget=>200))
SELECT CASE WHEN r.n>=12 THEN '  PASS' ELSE '  FAIL' END || '  related returns neighbours         rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'related',p_verse_id=>NULL,p_seed_post_id=>:pid,p_limit=>24,p_candidate_budget=>200) WHERE id=:pid)
SELECT CASE WHEN r.n=0 THEN '  PASS' ELSE '  FAIL' END || '  related excludes the seed post' FROM r;

\echo
\echo == 4. Trending ==
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'trending',p_verse_id=>NULL,p_limit=>12,p_candidate_budget=>200))
SELECT '  PASS  trending executes                rows=' || r.n FROM r;
WITH r AS (SELECT count(*) n FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'trending',p_verse_id=>NULL,p_limit=>30,p_candidate_budget=>200) x JOIN rora_posts p ON p.id=x.id WHERE p.created_at > (now() AT TIME ZONE 'utc'))
SELECT CASE WHEN r.n=0 THEN '  PASS' ELSE '  FAIL' END || '  no future-dated post trends' FROM r;

\echo
\echo == 5. Self-Verse queue health ==
SELECT '  ' || status || ' = ' || count(*) FROM self_verse_target_feature_jobs GROUP BY status;
SELECT '  self_verse_job_health -> ' || row_to_json(h)::text FROM self_verse_job_health(NULL) h LIMIT 1;

\echo
\echo == 6. Tracker ==
SELECT '  tracker snapshots = ' || count(*) FROM verse_tracker_snapshots;

\echo
\echo == 7. Explore seeds ==
SELECT CASE WHEN count(*)=count(seed_emb) AND count(*)>0 THEN '  PASS' ELSE '  FAIL' END
       || '  seeds with vectors  ' || count(seed_emb) || '/' || count(*) FROM verse_aesthetics_seed WHERE verse_type='aesthetics';

\echo
\echo == 8. Visibility containment ==
SELECT CASE WHEN count(*)=0 THEN '  PASS' ELSE '  FAIL' END || '  private posts of other users in feed = ' || count(*)
FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'latest',p_verse_id=>NULL,p_limit=>96,p_candidate_budget=>300) x
JOIN rora_posts p ON p.id=x.id WHERE p.visibility='private' AND p.user_id <> :uid;

SELECT CASE WHEN count(*)=0 THEN '  PASS' ELSE '  FAIL' END || '  moderation-hidden posts in feed     = ' || count(*)
FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_mode=>'latest',p_verse_id=>NULL,p_limit=>96,p_candidate_budget=>300) x
JOIN moderation_subject_state m ON m.subject_id = x.id::text AND m.subject_type='post'
WHERE COALESCE(m.visibility_state,'visible') <> 'visible';
