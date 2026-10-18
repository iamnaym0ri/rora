-- MAIN-B5 release verification: read-only catalog and data checks for D1-D7.
--
-- SELECT only. Run it inside a READ ONLY transaction that is rolled back, e.g.
--   { echo 'BEGIN TRANSACTION READ ONLY;'; cat MAIN_B5_verify_readonly.sql; echo 'ROLLBACK;'; } | psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1
-- (the pooler ignores PGOPTIONS, so set read-only in the transaction itself).
-- Every row is one check: step, check, ok, detail. Before the release, D1-D4
-- read ok = false; after each applied step, its rows read ok = true. Unchanged
-- invariants (RLS, grants, the other first-generation rows) must read true both
-- before and after. The grant baseline is what the live catalog showed on
-- 2026-10-17 (RLS guards the rows); a changed signature means something other
-- than B5 changed a grant.

WITH
d1 AS (
  SELECT c.convalidated,
         pg_get_constraintdef(c.oid) AS def
  FROM pg_constraint c
  WHERE c.conrelid = 'public.content_reports'::regclass
    AND c.conname = 'content_reports_reason_code_check'
),
d2_check AS (
  SELECT c.convalidated, pg_get_constraintdef(c.oid) AS def
  FROM pg_constraint c
  WHERE c.conrelid = 'public.client_operation_receipts'::regclass
    AND c.conname = 'client_operation_receipts_kind_check'
),
d2_cols AS (
  SELECT count(*) FILTER (WHERE column_name = 'client_operation_id' AND data_type = 'uuid' AND is_nullable = 'YES') AS op_col,
         count(*) FILTER (WHERE column_name = 'client_request_hash' AND data_type = 'text' AND is_nullable = 'YES') AS hash_col
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profile_verse_comments'
),
d2_trigger AS (
  SELECT count(*) AS n
  FROM pg_trigger t
  WHERE t.tgrelid = 'public.profile_verse_comments'::regclass
    AND t.tgname = 'record_client_operation' AND NOT t.tgisinternal
),
d2_fns AS (
  SELECT p.oid, p.proname
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('mutate_owned_rora_comment_v2', 'mutate_owned_profile_verse_comment_v2')
),
d3 AS (
  SELECT i.indisunique, i.indisvalid
  FROM pg_index i
  WHERE i.indexrelid = to_regclass('public.bug_reports_failure_operation_uidx')
),
d3_dups AS (
  SELECT count(*) AS groups FROM (
    SELECT reporter_user_id, attachments->'failure'->>'operationId'
    FROM public.bug_reports
    WHERE reporter_user_id IS NOT NULL AND (attachments->'failure'->>'operationId') IS NOT NULL
    GROUP BY 1, 2 HAVING count(*) > 1
  ) g
),
d4 AS (
  SELECT verse_id, slug, visibility, is_predefined FROM public.verses WHERE verse_id IN (1, 2, 3, 4)
),
fn AS (
  SELECT p.proname, p.oid, p.prosecdef, pg_get_functiondef(p.oid) AS def
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('set_self_verse_identity_dormant_v1', 'preserve_child_safety_report_subject_v1',
                      'child_safety_preservation_status_v1', 'begin_media_storage_removal_v1', 'commit_staged_verse_dm_v1')
),
d6_tables AS (
  SELECT c.relname, c.relrowsecurity,
         has_table_privilege('service_role', c.oid, 'SELECT') OR has_table_privilege('anon', c.oid, 'SELECT')
           OR has_table_privilege('authenticated', c.oid, 'SELECT') AS readable
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname IN ('child_safety_preservations', 'child_safety_preserved_media')
),
rls AS (
  SELECT c.relname, c.relrowsecurity
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname IN ('content_reports', 'client_operation_receipts', 'profile_verse_comments', 'bug_reports', 'verses')
)
SELECT 'D1' AS step, 'reason CHECK lists hate_speech and violent_content, validated' AS check,
       coalesce(bool_and(convalidated AND def LIKE '%hate_speech%' AND def LIKE '%violent_content%'), false) AS ok,
       coalesce(max(def), 'constraint missing') AS detail
FROM d1
UNION ALL
SELECT 'D2', 'receipt kinds CHECK has the three B5 kinds, validated',
       coalesce(bool_and(convalidated AND def LIKE '%main_comment_edit%' AND def LIKE '%profile_verse_comment_edit%'
         AND def LIKE '%''profile_verse_comment''%'), false),
       coalesce(max(def), 'constraint missing')
FROM d2_check
UNION ALL
SELECT 'D2', 'profile_verse_comments has nullable client_operation_id (uuid) and client_request_hash (text)',
       op_col = 1 AND hash_col = 1, format('client_operation_id=%s client_request_hash=%s', op_col, hash_col)
FROM d2_cols
UNION ALL
SELECT 'D2', 'record_client_operation trigger on profile_verse_comments', n = 1, format('triggers=%s', n)
FROM d2_trigger
UNION ALL
SELECT 'D2', 'both v2 functions exist; service_role may execute; anon and authenticated may not',
       count(*) = 2 AND coalesce(bool_and(has_function_privilege('service_role', oid, 'EXECUTE')
         AND NOT has_function_privilege('anon', oid, 'EXECUTE')
         AND NOT has_function_privilege('authenticated', oid, 'EXECUTE')), false),
       format('functions=%s', count(*))
FROM d2_fns
UNION ALL
SELECT 'D3', 'bug_reports_failure_operation_uidx exists, unique and valid',
       coalesce(bool_and(indisunique AND indisvalid), false), format('indexes=%s', count(*))
FROM d3
UNION ALL
SELECT 'D3', 'no duplicate failure reports per account and operation (preflight)', groups = 0, format('duplicate_groups=%s', groups)
FROM d3_dups
UNION ALL
SELECT 'D4', 'verse 1 aesthetics is public (SENSITIVE; owner-approved 2026-10-18 for the release grant)',
       coalesce(bool_and(slug = 'aesthetics' AND is_predefined AND visibility = 'public'), false),
       coalesce(max(format('slug=%s visibility=%s', slug, visibility)), 'verse 1 missing')
FROM d4 WHERE verse_id = 1
UNION ALL
SELECT 'D5', 'set_self_verse_identity_dormant_v1 exists, SECURITY DEFINER, service_role only (owner-approved sensitive)',
       count(*) = 1 AND coalesce(bool_and(prosecdef AND has_function_privilege('service_role', oid, 'EXECUTE')
         AND NOT has_function_privilege('anon', oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', oid, 'EXECUTE')
         AND def LIKE '%purge_after = NULL%' AND def LIKE '%''dormant''%'), false),
       format('functions=%s', count(*))
FROM fn WHERE proname = 'set_self_verse_identity_dormant_v1'
UNION ALL
SELECT 'D6', 'preservation tables exist with RLS on and no SELECT for service_role, anon or authenticated (SENSITIVE)',
       count(*) = 2 AND coalesce(bool_and(relrowsecurity AND NOT readable), false),
       coalesce(string_agg(format('%s rls=%s readable=%s', relname, relrowsecurity, readable), ' ' ORDER BY relname), 'tables missing')
FROM d6_tables
UNION ALL
SELECT 'D6', 'preserve and status functions exist, SECURITY DEFINER, service_role only',
       count(*) = 2 AND coalesce(bool_and(prosecdef AND has_function_privilege('service_role', oid, 'EXECUTE')
         AND NOT has_function_privilege('anon', oid, 'EXECUTE') AND NOT has_function_privilege('authenticated', oid, 'EXECUTE')), false),
       format('functions=%s', count(*))
FROM fn WHERE proname IN ('preserve_child_safety_report_subject_v1', 'child_safety_preservation_status_v1')
UNION ALL
SELECT 'D6', 'begin_media_storage_removal_v1 honours child_safety_preserved_media (2 checks, beside the 2 hold checks)',
       coalesce(bool_and((length(def) - length(replace(def, 'FROM child_safety_preserved_media WHERE bucket=p_bucket', ''))) / length('FROM child_safety_preserved_media WHERE bucket=p_bucket') = 2
         AND (length(def) - length(replace(def, 'FROM safety_media_holds WHERE bucket=p_bucket', ''))) / length('FROM safety_media_holds WHERE bucket=p_bucket') = 2), false),
       'gate definition'
FROM fn WHERE proname = 'begin_media_storage_removal_v1'
UNION ALL
SELECT 'D7', 'commit_staged_verse_dm_v1 accepts 1-6 stages (5 files + GIF); per-file 50,000,000 unchanged',
       coalesce(bool_and(def LIKE '%jsonb_array_length(p_stages) NOT BETWEEN 1 AND 6%' AND def NOT LIKE '%jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4%'
         AND def LIKE '%st.size_bytes NOT BETWEEN 1 AND 50000000%'), false),
       'commit definition'
FROM fn WHERE proname = 'commit_staged_verse_dm_v1'
UNION ALL
SELECT 'invariant', 'verses 2-4 (tech, anime, car) stay predefined and invite_only',
       count(*) = 3 AND bool_and(is_predefined AND visibility = 'invite_only'),
       string_agg(format('%s=%s', slug, visibility), ' ' ORDER BY verse_id)
FROM d4 WHERE verse_id IN (2, 3, 4)
UNION ALL
SELECT 'invariant', 'RLS still enabled on the five touched tables',
       count(*) = 5 AND bool_and(relrowsecurity),
       string_agg(format('%s=%s', relname, relrowsecurity), ' ' ORDER BY relname)
FROM rls
UNION ALL
SELECT 'invariant', 'anon/authenticated table privileges unchanged from the 2026-10-17 read (B5 changes no grant)',
       string_agg(sig, ' ' ORDER BY sig) =
         'anon:bug_reports=--- anon:client_operation_receipts=--- anon:content_reports=SIU anon:profile_verse_comments=--- anon:verses=SIU '
         || 'authenticated:bug_reports=--- authenticated:client_operation_receipts=--- authenticated:content_reports=SIU '
         || 'authenticated:profile_verse_comments=SIU authenticated:verses=SIU',
       string_agg(sig, ' ' ORDER BY sig)
FROM (
  SELECT format('%s:%s=%s%s%s', r, t,
           CASE WHEN has_table_privilege(r, 'public.' || t, 'SELECT') THEN 'S' ELSE '-' END,
           CASE WHEN has_table_privilege(r, 'public.' || t, 'INSERT') THEN 'I' ELSE '-' END,
           CASE WHEN has_table_privilege(r, 'public.' || t, 'UPDATE') THEN 'U' ELSE '-' END) AS sig
  FROM unnest(ARRAY['content_reports', 'client_operation_receipts', 'profile_verse_comments', 'bug_reports', 'verses']) AS t,
       unnest(ARRAY['anon', 'authenticated']) AS r
) privileges
ORDER BY 1, 2;
