set search_path = r5, public;
\echo '=== FOLLOW-UP: is the GIN on reason_codes ever the right plan? ==='

-- The first measurement used `doxxing`, which matches ~1 in 7 rows. A GIN is
-- for SELECTIVE predicates, so this adds a rare code and asks again.
insert into moderation_subject_state
  (subject_type, subject_id, origin_architecture, decision_state, visibility_state, reason_codes, confidence_scores, updated_at)
select 'post', 'rare-' || g, 'main', 'pending_review', 'visible',
       array['csam_suspected'], '{}'::jsonb, now() - (g || ' minutes')::interval
from generate_series(1, 40) g;
analyze moderation_subject_state;

\echo '--- rare reason code, WITH the GIN available ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and reason_codes @> array['csam_suspected']
 order by updated_at desc, id desc limit 50;

\echo '--- rare reason code, GIN DISABLED (what it costs without) ---'
begin;
drop index mss_reason_codes_gin_idx;
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and reason_codes @> array['csam_suspected']
 order by updated_at desc, id desc limit 50;
rollback;

\echo ''
\echo '=== FOLLOW-UP: does the origin composite make the plain one redundant? ==='
\echo '--- decision_state only, both composites available ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' order by updated_at desc, id desc limit 50;

\echo '--- decision_state only, WITHOUT the plain composite ---'
begin;
drop index mss_state_updated_idx;
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' order by updated_at desc, id desc limit 50;
rollback;

\echo ''
\echo '=== FOLLOW-UP: the numeric-handle case the old search could not reach ==='
explain (analyze, buffers, timing off, summary off)
select id, username from rora where username ilike '%1100%' limit 20;

\echo ''
\echo '=== FOLLOW-UP: total exact count on a filtered queue page ==='
explain (analyze, buffers, timing off, summary off)
select count(*) from moderation_subject_state
 where decision_state = 'pending_review' and origin_architecture = 'verse';
