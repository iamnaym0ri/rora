-- MAIN-B4 owner verification queries. Read-only catalog/row reads; run the block
-- for the step just applied. psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>
-- runs every block, which is safe at any step (expected values per step below).

-- STEP 1 (after prelude): table absent; prelude compactor present, security
-- definer, service-only. Expect receipt_table NULL, prelude_body true, anon/auth false.
SELECT to_regclass('public.verse_dm_operation_receipts') AS receipt_table;
SELECT p.oid::regprocedure AS fn, p.prosecdef AS security_definer,
       position('Proven no table' in p.prosrc) > 0 AS prelude_body,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p WHERE p.oid = to_regprocedure('public.expire_verse_dm_operations_v1(integer)');

-- STEP 3 PREFLIGHT (before applying step 3): must return ZERO rows. Any row is a
-- duplicate report group; stop and decide with the owner (no report is deleted).
SELECT reporter_user_id, subject_type, subject_id, count(*) AS reports
FROM public.content_reports WHERE reporter_user_id IS NOT NULL
GROUP BY 1, 2, 3 HAVING count(*) > 1;

-- STEP 3 (after schema bundle): table, FK cascade to rora, RLS on, no anon/auth
-- table access, prelude replaced by the real compactor (prelude_body false),
-- Hub checks allow 50,000,000, report index valid.
SELECT c.relname, c.relrowsecurity AS rls,
       has_table_privilege('anon', c.oid, 'SELECT') AS anon_select,
       has_table_privilege('authenticated', c.oid, 'SELECT') AS authenticated_select,
       has_table_privilege('service_role', c.oid, 'SELECT') AS service_select
FROM pg_class c WHERE c.oid = to_regclass('public.verse_dm_operation_receipts');
SELECT conname, confrelid::regclass AS references, confdeltype AS on_delete  -- expect rora, 'c'
FROM pg_constraint WHERE conrelid = to_regclass('public.verse_dm_operation_receipts') AND contype = 'f';
SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS def
FROM pg_constraint WHERE conname IN ('channel_hub_attachment_stages_size_bytes_check',
  'channel_hub_message_attachments_size_bytes_check');
SELECT p.oid::regprocedure AS fn, position('Proven no table' in p.prosrc) > 0 AS prelude_body,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_exec
FROM pg_proc p WHERE p.oid IN (to_regprocedure('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'),
  to_regprocedure('public.expire_verse_dm_operations_v1(integer)'));
SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_verse_favourite_v1') AS favourite_fn;
SELECT i.indexrelid::regclass AS idx, i.indisvalid AS valid, i.indisunique AS uniq
FROM pg_index i WHERE i.indexrelid = to_regclass('public.content_reports_reporter_subject_uidx');

-- STEP 5 (after first-generation transaction): all 13 audited rows invite_only;
-- builder privacy invite_only for 13 and 139 only among the six changed rows.
SELECT verse_id, slug, status, visibility, builder_config->>'privacy' AS privacy
FROM public.verses WHERE verse_id IN (1,2,3,4,11,12,13,14,137,138,139,140,145) ORDER BY verse_id;
SELECT count(*) FILTER (WHERE visibility = 'invite_only') AS invite_only_rows, count(*) AS audited_rows
FROM public.verses WHERE verse_id IN (1,2,3,4,11,12,13,14,137,138,139,140,145);
-- Media authority keeps identity, owner, security definer and ACL (compare with
-- evidence/catalog-owner-policy-media-before.json); exactly four new seat predicates.
SELECT p.oid::regprocedure AS fn, pg_get_userbyid(p.proowner) AS owner, p.prosecdef, p.proconfig, p.proacl,
       (length(p.prosrc) - length(replace(p.prosrc, 'fg.verse_id IN (1,2,3,4)', ''))) / length('fg.verse_id IN (1,2,3,4)') AS seat_predicates
FROM pg_proc p WHERE p.oid = to_regprocedure('public.authorize_owned_media_v4(uuid,bigint)');
