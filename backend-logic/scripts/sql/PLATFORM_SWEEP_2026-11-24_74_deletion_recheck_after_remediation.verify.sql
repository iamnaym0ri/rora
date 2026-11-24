-- Read-only live-catalog verification of 74: one row, every check true.
SELECT
 (SELECT prosecdef AND provolatile='s' FROM pg_proc WHERE oid='public.deletion_verification_last_decision_v1(bigint)'::regprocedure) AS last_decision_ok,
 NOT has_function_privilege('anon','public.deletion_verification_last_decision_v1(bigint)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.deletion_verification_last_decision_v1(bigint)','EXECUTE')
  AND NOT has_function_privilege('service_role','public.deletion_verification_last_decision_v1(bigint)','EXECUTE') AS last_decision_grants_ok,
 has_function_privilege('service_role','public.record_deletion_remediation_v1(bigint,bigint,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.record_deletion_remediation_v1(bigint,bigint,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.record_deletion_remediation_v1(bigint,bigint,jsonb)','EXECUTE') AS remediation_grants_ok,
 has_function_privilege('service_role','public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE')
  AND NOT has_function_privilege('anon','public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)','EXECUTE') AS recheck_grants_ok,
 (SELECT prosecdef FROM pg_proc WHERE oid='public.record_deletion_remediation_v1(bigint,bigint,jsonb)'::regprocedure)
  AND (SELECT prosecdef FROM pg_proc WHERE oid='public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)'::regprocedure) AS definer_ok,
 md5(pg_get_functiondef('public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer)'::regprocedure))='560ca418ff5e568fad7af78956e5cef0' AS person_path_unchanged,
 to_regprocedure('public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)') IS NOT NULL AS system_path_present;
