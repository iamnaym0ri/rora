-- Per-shape server-side latency for the feed candidate functions.
--   infra/vps/rsql.sh < infra/vps/shape-benchmark.sql | grep -E "^--|Execution Time"
-- Three runs per shape. Discard run 1 (cold cache) — it has misled this program twice.

\pset tuples_only on
\pset format unaligned
SELECT id AS sub_id FROM verse_sub_accounts WHERE versetype='aesthetics' AND verse_id IS NULL LIMIT 1 \gset
SELECT user_id AS uid FROM verse_sub_accounts WHERE id=:sub_id \gset
SELECT id AS pid FROM rora_posts WHERE verse_type='aesthetics' ORDER BY id DESC LIMIT 1 \gset
\set EX 'EXPLAIN (ANALYZE, TIMING OFF, COSTS OFF, SUMMARY ON) '
\echo --for_you--
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'for_you',p_limit=>30,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'for_you',p_limit=>30,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'for_you',p_limit=>30,p_candidate_budget=>200);
\echo --aesthetic_goth--
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'aesthetic',p_seed_key=>'goth',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'aesthetic',p_seed_key=>'goth',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'aesthetic',p_seed_key=>'goth',p_limit=>12,p_candidate_budget=>200,p_min_score=>0.26);
\echo --post_detail--
:EX SELECT count(*) FROM verse_post_detail_v1(:pid,:'uid','aesthetics',NULL);
:EX SELECT count(*) FROM verse_post_detail_v1(:pid,:'uid','aesthetics',NULL);
:EX SELECT count(*) FROM verse_post_detail_v1(:pid,:'uid','aesthetics',NULL);
\echo --related--
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'related',p_seed_post_id=>:pid,p_limit=>24,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'related',p_seed_post_id=>:pid,p_limit=>24,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'related',p_seed_post_id=>:pid,p_limit=>24,p_candidate_budget=>200);
\echo --trending--
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'trending',p_limit=>12,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'trending',p_limit=>12,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'trending',p_limit=>12,p_candidate_budget=>200);
\echo --latest--
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'latest',p_limit=>12,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'latest',p_limit=>12,p_candidate_budget=>200);
:EX SELECT count(*) FROM verse_feed_candidates_v1(p_user_id=>:'uid',p_subaccount_id=>:sub_id,p_verse_type=>'aesthetics',p_verse_id=>NULL,p_mode=>'latest',p_limit=>12,p_candidate_budget=>200);
