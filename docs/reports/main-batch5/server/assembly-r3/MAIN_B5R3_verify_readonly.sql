-- MAIN-B5 round 3: read-only verification of D11 and D12, one row per check
-- (step, check, ok, detail). Written at round-3 assembly.
--
-- Run ONLY inside: BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; ... ROLLBACK;
-- It reads the catalog and pg_get_functiondef; it writes nothing.
--
-- Expected before the release: every P row t; every D11 and D12 row f.
-- After D11: the D11 row t. After D12: every D12 row t. P rows stay t.
-- A P row that reads f is drift: stop and report it.
WITH
ev AS (
  SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
   WHERE conrelid = 'public.inbox_events'::regclass AND conname = 'inbox_events_valid_event_type'
),
jr AS (
  SELECT
    (SELECT pg_get_constraintdef(oid) FROM pg_constraint
      WHERE conrelid = 'public.verse_join_requests'::regclass AND conname = 'verse_join_requests_status_check') AS status_check,
    (SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'verse_join_requests_pending_uniq') AS pending_uniq
),
idf AS (
  SELECT md5(replace(pg_get_functiondef('public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)'::regprocedure), chr(13), '')) AS md5
),
d12 AS (
  SELECT p.oid, p.prosecdef, p.proconfig, pg_get_functiondef(p.oid) AS def, pg_get_userbyid(p.proowner) AS owner
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'accept_verse_join_request_v1'
     AND pg_get_function_identity_arguments(p.oid) = 'p_request_id bigint, p_attempt text, p_owner_user_id bigint, p_profiledata jsonb'
)
SELECT 'P' AS step, 'inbox_events_valid_event_type present, with the TRACK_B direct_message_received addition' AS "check",
       COALESCE((SELECT position('direct_message_received' IN def) > 0 FROM ev), false) AS ok, NULL::text AS detail
UNION ALL
SELECT 'P', 'verse_join_requests: status CHECK allows pending/approved/declined/cancelled; the pending-unique index exists',
       COALESCE((SELECT status_check LIKE '%pending%' AND status_check LIKE '%approved%' AND status_check LIKE '%declined%'
                        AND status_check LIKE '%cancelled%' AND pending_uniq LIKE '%WHERE (status = ''pending''::text)%' FROM jr), false), NULL
UNION ALL
SELECT 'P', 'ensure_self_verse_identity_v1 equals the D12 proof fixture (md5 without CR 35ffe805...)',
       (SELECT md5 = '35ffe80564269c96c0a9773e22dccdec' FROM idf), (SELECT md5 FROM idf)
UNION ALL
SELECT 'D11', 'inbox_events_valid_event_type accepts verse_join_accepted and keeps every earlier value',
       COALESCE((SELECT position('verse_join_accepted' IN def) > 0 AND position('direct_message_received' IN def) > 0
                        AND position('verse_join_requested' IN def) > 0 AND position('group_ownership_transferred' IN def) > 0 FROM ev), false), NULL
UNION ALL
SELECT 'D12', 'accept_verse_join_request_v1(bigint,text,bigint,jsonb) exists, SECURITY DEFINER, search_path public, pg_temp',
       COALESCE((SELECT prosecdef AND proconfig = ARRAY['search_path=public, pg_temp'] FROM d12), false), (SELECT owner FROM d12)
UNION ALL
SELECT 'D12', 'EXECUTE: service_role yes; anon, authenticated and PUBLIC no',
       COALESCE((SELECT has_function_privilege('service_role', oid, 'EXECUTE')
                    AND NOT has_function_privilege('anon', oid, 'EXECUTE')
                    AND NOT has_function_privilege('authenticated', oid, 'EXECUTE')
                    AND NOT EXISTS (SELECT 1 FROM aclexplode((SELECT proacl FROM pg_proc WHERE pg_proc.oid = d12.oid)) a WHERE a.grantee = 0)
                  FROM d12), false), NULL
UNION ALL
SELECT 'D12', 'the body is D12: row lock, the attempt check, the identity call and the done mark',
       COALESCE((SELECT def LIKE '%FOR UPDATE%' AND def LIKE '%{acceptance,attempt}%' AND def LIKE '%ensure_self_verse_identity_v1%'
                        AND def LIKE '%''done''%' FROM d12), false), NULL;
