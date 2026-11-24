-- Read-only live-catalog verification of 73: one row, every check true.
SELECT
 (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='account_deletion_verifications'
   AND column_name IN ('system_outcome','system_check','system_check_due_at') AND is_nullable='YES')=3 AS columns_ok,
 (SELECT count(*) FROM pg_constraint WHERE conrelid='public.account_deletion_verifications'::regclass AND contype='c'
   AND (pg_get_constraintdef(oid) LIKE '%system_outcome%' OR pg_get_constraintdef(oid) LIKE '%system_check%'))=2 AS column_checks_ok,
 (SELECT indexdef LIKE '%(system_check_due_at NULLS FIRST)%state = ''pending''%' FROM pg_indexes WHERE schemaname='public'
   AND indexname='account_deletion_verifications_system_due') AS due_index_ok,
 (SELECT relrowsecurity FROM pg_class WHERE oid='public.recovery_point_listing'::regclass) AS listing_rls_ok,
 has_table_privilege('service_role','public.recovery_point_listing','SELECT')
  AND NOT has_table_privilege('service_role','public.recovery_point_listing','INSERT')
  AND NOT has_table_privilege('anon','public.recovery_point_listing','SELECT')
  AND NOT has_table_privilege('authenticated','public.recovery_point_listing','SELECT') AS listing_grants_ok,
 (SELECT count(*) FROM pg_constraint WHERE conrelid='public.recovery_point_listing'::regclass AND contype IN ('p','c'))=6 AS listing_constraints_ok,
 has_function_privilege('service_role','public.deletion_system_evidence_v1(bigint,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.deletion_system_evidence_v1(bigint,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.deletion_system_evidence_v1(bigint,jsonb)','EXECUTE') AS evidence_grants_ok,
 has_function_privilege('service_role','public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE') AS record_grants_ok,
 (SELECT prosecdef FROM pg_proc WHERE oid='public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)'::regprocedure)
  AND (SELECT prosecdef AND provolatile='s' FROM pg_proc WHERE oid='public.deletion_system_evidence_v1(bigint,jsonb)'::regprocedure) AS definer_ok,
 md5(pg_get_functiondef('public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer)'::regprocedure))='560ca418ff5e568fad7af78956e5cef0' AS person_path_unchanged,
 (SELECT count(*) FROM public.account_deletion_verifications WHERE system_outcome IS NOT NULL OR system_check IS NOT NULL OR system_check_due_at IS NOT NULL)=0 AS no_row_rewritten_at_apply;
