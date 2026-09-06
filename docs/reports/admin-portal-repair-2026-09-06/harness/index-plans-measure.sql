set search_path = r5, public;
-- ── The representative queries, measured BEFORE any new index ──────────────
\echo '=== BASELINE (no added indexes) ==='

\echo '--- Q1  username contains  (the repaired handle lookup) ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where username ilike '%name_4242%' limit 20;

\echo '--- Q2  username prefix  (what a b-tree COULD serve) ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where username ilike 'user_4242%' limit 20;

\echo '--- Q3  exact id ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where id = 4242;

\echo '--- Q4  queue: decision_state + origin, ordered, paged ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and origin_architecture = 'verse'
 order by updated_at desc, id desc limit 50;

\echo '--- Q5  queue: decision_state + reason_codes @> , ordered, paged ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and reason_codes @> array['doxxing']
 order by updated_at desc, id desc limit 50;

\echo '--- Q6  audit: action_type + window, ordered, paged ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log
 where action_type = 'content_removed' and created_at >= now() - interval '2 days'
 order by created_at desc, id desc limit 100;

\echo '--- Q7  audit: exact target ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log where target_type = 'user' and target_id = '400000'
 order by created_at desc, id desc limit 100;

\echo '--- Q8  audit: correlation chain ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log where correlation_id = 'cor-12345'
 order by created_at asc, id asc limit 100;

-- ── The recon's claim, tested directly ─────────────────────────────────────
\echo ''
\echo '=== THE RECON SHORTCUT, TESTED ==='
create index rora_lower_username_idx on rora (lower(username));
analyze rora;

\echo '--- Q1 again, WITH an index on lower(username) ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where username ilike '%name_4242%' limit 20;

\echo '--- Q2 again, WITH an index on lower(username) ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where username ilike 'user_4242%' limit 20;

-- ── Candidate indexes chosen from the actual columns and operators ─────────
\echo ''
\echo '=== CANDIDATES ==='
create extension if not exists pg_trgm;
create index rora_username_trgm_idx on rora using gin (username gin_trgm_ops);
create index mss_state_updated_idx on moderation_subject_state (decision_state, updated_at desc, id desc);
create index mss_state_origin_updated_idx on moderation_subject_state (decision_state, origin_architecture, updated_at desc, id desc);
create index mss_reason_codes_gin_idx on moderation_subject_state using gin (reason_codes);
create index pal_action_created_idx on privilege_audit_log (action_type, created_at desc, id desc);
create index pal_target_created_idx on privilege_audit_log (target_type, target_id, created_at desc);
create index pal_correlation_idx on privilege_audit_log (correlation_id, created_at);
analyze;

\echo '--- Q1 with a trigram index ---'
explain (analyze, buffers, timing off, summary off)
select id, username, email, created_at from rora where username ilike '%name_4242%' limit 20;

\echo '--- Q4 with the composite ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and origin_architecture = 'verse'
 order by updated_at desc, id desc limit 50;

\echo '--- Q5 with the GIN on reason_codes ---'
explain (analyze, buffers, timing off, summary off)
select * from moderation_subject_state
 where decision_state = 'pending_review' and reason_codes @> array['doxxing']
 order by updated_at desc, id desc limit 50;

\echo '--- Q6 with the composite ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log
 where action_type = 'content_removed' and created_at >= now() - interval '2 days'
 order by created_at desc, id desc limit 100;

\echo '--- Q7 with the composite ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log where target_type = 'user' and target_id = '400000'
 order by created_at desc, id desc limit 100;

\echo '--- Q8 with the composite ---'
explain (analyze, buffers, timing off, summary off)
select * from privilege_audit_log where correlation_id = 'cor-12345'
 order by created_at asc, id asc limit 100;

\echo ''
\echo '=== INDEX SIZES ==='
select indexrelname, pg_size_pretty(pg_relation_size(indexrelid)) as size, idx_scan
  from pg_stat_user_indexes order by pg_relation_size(indexrelid) desc;
