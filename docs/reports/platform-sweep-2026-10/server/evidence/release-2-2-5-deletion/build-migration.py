from pathlib import Path
import json,hashlib
root=Path.cwd()
j=json.loads((root/'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-deletion/catalog-before.json').read_text())
f={x['signature'].split('(')[0]:x for x in j['functions']}
old=f['purge_account_database_v2']['definition']
new=old.replace("owned_refs text[];", "owned_refs text[]; staff_inventory jsonb;")
a=" PERFORM assert_admin_erasure_ready_v1(p_request_id,p_token,p_subject_email);"
b=" THEN RAISE EXCEPTION 'copy_review_required'; END IF;"
start=new.index(a);end=new.index(b,start)+len(b)
new=new[:start]+""" -- Automatic disposition replaces both pre-purge review gates (owner, 6 Nov).
 IF account_child_safety_hold_v1(uid) IS NOT NULL THEN RAISE EXCEPTION 'child_safety_legal_hold'; END IF;
 staff_inventory:=dispose_account_admin_records_v1(uid,p_subject_email);"""+new[end:]
new=new.replace(' RETURN report;',""" -- Anonymisation changes retained record hashes. Refresh only records this
 -- transaction retained, without extending their original retention clocks.
 UPDATE admin_record_controls c SET content_hash=admin_record_hash_v1(c.record_kind,c.record_key)
 WHERE c.state<>'removed' AND uid=ANY(c.subject_ids) AND c.record_kind IN ('note','audit');
 -- This is evidence in preparation, not a completed verification item yet.
 INSERT INTO account_deletion_verifications(request_id,inventory)
 VALUES(r.id,jsonb_build_object('staff_records',staff_inventory))
 ON CONFLICT(request_id) DO NOTHING;
 RETURN report;""")
finish=f['finish_account_purge_v2']['definition']
newfinish=finish.replace('END;\n$function$',""" -- Committed with completion; a worker crash cannot lose the verification.
 INSERT INTO account_deletion_verifications(request_id,completed_at,inventory)
 VALUES(r.id,clock_timestamp(),'{}')
 ON CONFLICT(request_id) DO UPDATE SET completed_at=excluded.completed_at;
 UPDATE account_deletion_verifications SET inventory=inventory||jsonb_build_object(
   'cleanup_steps',(SELECT jsonb_object_agg(step,status) FROM account_cleanup_steps WHERE request_id=r.id),
   'backups','unknown','provider_derivatives','unknown','historical_copies','unknown')
 WHERE request_id=r.id;
END;
$function$""")
helper='''-- Match complete identifying text, not a handle embedded in an unrelated word.
CREATE OR REPLACE FUNCTION public.deletion_text_names_subject_v1(words text,p_handle text,p_email text,p_name text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE needle text; offset_at integer; found_at integer; relative_at integer;
BEGIN
 words:=lower(coalesce(words,''));
 FOREACH needle IN ARRAY ARRAY[CASE WHEN length(p_handle)>=3 THEN lower(p_handle) END,
  nullif(lower(p_email),''),CASE WHEN length(p_name)>=4 THEN lower(p_name) END] LOOP
  IF needle IS NULL THEN CONTINUE; END IF;
  offset_at:=1;
  LOOP
   relative_at:=strpos(substr(words,offset_at),needle);
   EXIT WHEN relative_at=0;
   found_at:=offset_at+relative_at-1;
   IF (found_at=1 OR substr(words,found_at-1,1)!~'[[:alnum:]_]')
    AND substr(words,found_at+length(needle),1)!~'[[:alnum:]_]'
   THEN RETURN true; END IF;
   offset_at:=found_at+1;
  END LOOP;
 END LOOP;
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.deletion_text_names_subject_v1(text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- A manual-review candidate may match any numeric scalar. Automatic erasure
-- requires a named identity field or identifying text, never an unrelated count.
CREATE OR REPLACE FUNCTION public.deletion_json_names_subject_v1(value jsonb,p_user bigint,p_handle text,p_email text,p_name text,p_identity boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE pair record; piece jsonb; words text;
BEGIN
 IF value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(value)='object' THEN
  FOR pair IN SELECT * FROM jsonb_each(value) LOOP
   IF deletion_json_names_subject_v1(pair.value,p_user,p_handle,p_email,p_name,
     lower(replace(pair.key,'_','')) IN ('userid','userids','actoruserid','owneruserid','targetuserid','subjectuserid','linkeduserid','recipientuserid','senderuserid'))
   THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(value)='array' THEN
  FOR piece IN SELECT * FROM jsonb_array_elements(value) LOOP
   IF deletion_json_names_subject_v1(piece,p_user,p_handle,p_email,p_name,p_identity) THEN RETURN true; END IF;
  END LOOP;
 ELSE
  words:=lower(value#>>'{}');
  RETURN coalesce((p_identity AND words=p_user::text)
   OR (jsonb_typeof(value)='string' AND deletion_text_names_subject_v1(words,p_handle,p_email,p_name)),false);
 END IF;
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.deletion_json_names_subject_v1(jsonb,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;

-- Internal only: caller holds the purge claim and locks the staff tables.
-- Default is erasure. Only an existing record-specific hold or already bounded
-- policy retention survives; this does not create new retention permissions.
CREATE OR REPLACE FUNCTION public.dispose_account_admin_records_v1(p_user bigint,p_email text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE candidate jsonb; c admin_record_controls; rule admin_retention_rules;
 removed integer:=0; held integer:=0; security integer:=0; rights integer:=0; keep boolean;
 handle text; address text; full_name text;
BEGIN
 SELECT username,coalesce(nullif(btrim(p_email),''),email),name INTO handle,address,full_name FROM rora WHERE id=p_user;
 FOR candidate IN SELECT * FROM admin_privacy_candidates_internal_v1(p_user,p_email) LOOP
  -- Historical aggregates cannot identify an individual's contribution.
  IF candidate->>'kind'='audience' THEN CONTINUE; END IF;
  SELECT * INTO c FROM admin_record_controls
   WHERE record_kind=candidate->>'kind' AND record_key=candidate->>'key' FOR UPDATE;
  -- The old list was deliberately broad for a human reviewer. Keep unrelated
  -- numeric coincidences out of an automatic erasure decision.
  IF candidate->>'kind'='note' AND NOT coalesce(
    candidate->'record'->>'user_id'=p_user::text OR p_user=ANY(c.subject_ids)
    OR EXISTS(SELECT 1 FROM privileged_accounts WHERE id::text=candidate->'record'->>'author_account_id' AND linked_user_id=p_user)
    OR deletion_text_names_subject_v1(candidate->'record'->>'body',handle,address,full_name),false)
  THEN CONTINUE; END IF;
  IF candidate->>'kind'='audit' AND NOT coalesce(
    (candidate->'record'->>'target_type'='user' AND candidate->'record'->>'target_id'=p_user::text)
    OR p_user=ANY(c.subject_ids)
    OR EXISTS(SELECT 1 FROM privileged_accounts WHERE id::text=candidate->'record'->>'actor_account_id' AND linked_user_id=p_user)
    OR deletion_json_names_subject_v1(candidate->'record'->'payload',p_user,handle,address,full_name)
    OR deletion_json_names_subject_v1(candidate->'record'->'control_plane_actor',p_user,handle,address,full_name)
    OR deletion_json_names_subject_v1(candidate->'record'->'scope_ref',p_user,handle,address,full_name),false)
  THEN CONTINUE; END IF;
  keep:=false;
  IF c.record_key IS NOT NULL THEN
   -- An elapsed hold review is not authority to destroy held evidence.
   IF c.state='held' THEN keep:=true; held:=held+1;
   ELSIF c.state IN ('reviewed','cleared') AND c.content_hash=candidate->>'hash'
     AND c.purpose IN ('security_accountability','rights_compliance') THEN
    SELECT * INTO rule FROM admin_retention_rules WHERE purpose=c.purpose;
    IF FOUND AND rule.enabled AND c.retention_origin_at IS NOT NULL
     AND c.expires_at>clock_timestamp()
     AND c.expires_at<=c.retention_origin_at+make_interval(days=>rule.retention_days)
     AND rule.retention_days<=(CASE c.purpose WHEN 'security_accountability' THEN 30 ELSE 90 END)
    THEN
     keep:=true;
     IF c.purpose='security_accountability' THEN security:=security+1; ELSE rights:=rights+1; END IF;
    END IF;
   END IF;
  END IF;
  IF keep THEN
   UPDATE admin_record_controls SET subject_ids=ARRAY(SELECT DISTINCT unnest(subject_ids||ARRAY[p_user]))
    WHERE record_kind=candidate->>'kind' AND record_key=candidate->>'key';
  ELSE
   IF candidate->>'kind'='note' THEN DELETE FROM user_case_notes WHERE id::text=candidate->>'key';
   ELSE DELETE FROM privilege_audit_log WHERE id::text=candidate->>'key'; END IF;
   UPDATE admin_record_controls SET state='removed',subject_ids='{}',content_hash=NULL,erasure_clearances='{}'
    WHERE record_kind=candidate->>'kind' AND record_key=candidate->>'key';
   removed:=removed+1;
  END IF;
 END LOOP;
 RETURN jsonb_build_object('erased',removed,'legal_hold',held,'security_30_days',security,'rights_90_days',rights);
END $$;
REVOKE ALL ON FUNCTION public.dispose_account_admin_records_v1(bigint,text) FROM PUBLIC,anon,authenticated,service_role;
'''
schema='''-- Owner addendum, 6 Nov 2026. Sensitive: automatic erasure, record retention,
-- admin/root verification. Apply after 40 and coordinator approval, before API.
-- No existing rows rewritten. Rollback preserves verification evidence.
BEGIN;
SET LOCAL lock_timeout = '5s';
'''
for name in ['purge_account_database_v2','finish_account_purge_v2','account_child_safety_hold_v1','admin_privacy_candidates_internal_v1','admin_record_hash_v1']:
 x=f[name];schema+=f"DO $$ BEGIN IF md5(pg_get_functiondef('public.{x['signature']}'::regprocedure))<>'{x['md5']}' THEN RAISE EXCEPTION 'migration_41_{name}_drift'; END IF; END $$;\n"
schema+='''CREATE TABLE public.account_deletion_verifications (
 request_id bigint PRIMARY KEY REFERENCES public.account_deletion_requests(id),
 completed_at timestamptz,
 inventory jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(inventory)='object'),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','copies_found','verified')),
 copy_findings jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(copy_findings)='object'),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 verified_by uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
 verified_at timestamptz,
 alerted_at timestamptz,
 CHECK(state<>'verified' OR verified_at IS NOT NULL)
);
COMMENT ON TABLE public.account_deletion_verifications IS
 'Post-purge rights verification: counts and cleanup states, no subject identity or content. Open until resolved; closed evidence expires 90 days after verification. Rollback preserves rows.';
ALTER TABLE public.account_deletion_verifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_verifications FROM PUBLIC,anon,authenticated;
GRANT SELECT,UPDATE,DELETE ON public.account_deletion_verifications TO service_role;
CREATE INDEX account_deletion_verifications_pending ON public.account_deletion_verifications(completed_at)
 WHERE completed_at IS NOT NULL AND state<>'verified';
'''
mutation='''CREATE OR REPLACE FUNCTION public.record_deletion_verification_v1(
 p_actor uuid,p_request bigint,p_revision bigint,p_action text,p_category text DEFAULT NULL,p_count integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v account_deletion_verifications; at timestamptz:=clock_timestamp();
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('admin','root'))
 THEN RAISE EXCEPTION 'deletion_verification_not_authorized'; END IF;
 SELECT * INTO v FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN
  -- A legitimate later discovery may reopen a case after its 90-day closed
  -- evidence expired. Serialize on the retained request, never on an account.
  IF p_action IS DISTINCT FROM 'copies_found' OR p_revision IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
  PERFORM 1 FROM account_deletion_requests WHERE id=p_request AND status='purged' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
  IF EXISTS(SELECT 1 FROM account_deletion_verifications WHERE request_id=p_request) THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
  INSERT INTO account_deletion_verifications(request_id,completed_at,inventory)
   SELECT id,purged_at,jsonb_build_object('backups','unknown','provider_derivatives','unknown','historical_copies','unknown')
   FROM account_deletion_requests WHERE id=p_request RETURNING * INTO v;
  p_revision:=v.revision;
 END IF;
 IF p_revision IS DISTINCT FROM v.revision THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
 IF p_action='verified' AND p_category IS NULL AND p_count IS NULL AND v.state<>'verified' THEN
  UPDATE account_deletion_verifications SET state='verified',verified_by=p_actor,verified_at=at,revision=revision+1
   WHERE request_id=p_request RETURNING * INTO v;
 ELSIF p_action='copies_found' AND p_category IN ('managed_media','staff_records','backups','provider_derivatives','historical_copies') AND p_count BETWEEN 1 AND 1000000 THEN
  UPDATE account_deletion_verifications SET state='copies_found',revision=revision+1,alerted_at=NULL,
   copy_findings=copy_findings||jsonb_build_object(p_category,p_count)
   WHERE request_id=p_request RETURNING * INTO v;
 ELSE RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 -- No deleted person's identifier or copied content in the audit payload.
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT p_actor,tier,'account_deletion_verification','platform','deletion-verification:'||p_request,
  jsonb_build_object('action',p_action,'category',p_category,'count',p_count) FROM privileged_accounts WHERE id=p_actor;
 RETURN to_jsonb(v);
END $$;
REVOKE ALL ON FUNCTION public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer) TO service_role;
'''
sql=schema+helper+new+';\n'+newfinish+';\n'+mutation+"NOTIFY pgrst,'reload schema';\nCOMMIT;\n"
path=root/'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql'
path.write_text(sql)
rollback="""-- Roll back API first; cannot undo accounts already erased. Restore pre-purge
-- review gates and preserve ALL verification evidence and its read access.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.account_deletion_requests IN SHARE ROW EXCLUSIVE MODE;
"""
for name,newdef in [('purge_account_database_v2',new),('finish_account_purge_v2',newfinish)]:
 x=f[name];digest=hashlib.md5(newdef.encode()).hexdigest()
 rollback+=f"DO $$ BEGIN IF md5(pg_get_functiondef('public.{x['signature']}'::regprocedure))<>'{digest}' THEN RAISE EXCEPTION 'rollback_41_{name}_drift'; END IF; END $$;\n"+x['definition']+';\n'
rollback+='REVOKE ALL ON FUNCTION public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer) FROM PUBLIC,anon,authenticated,service_role;\n'
rollback+="NOTIFY pgrst,'reload schema';\nCOMMIT;\n"
path.with_suffix('.rollback.sql').write_text(rollback)
# Provenance fixture: exact read-only catalog function bodies, no production rows.
fixture='-- Exact pre-41 live definitions, read-only catalog capture 6 Nov 2026. No data.\n'
for name in ['account_child_safety_hold_v1','purge_account_database_v2','finish_account_purge_v2']:
 fixture+=f[name]['definition']+';\n'+f"REVOKE ALL ON FUNCTION public.{f[name]['signature']} FROM PUBLIC,anon,authenticated;\nGRANT EXECUTE ON FUNCTION public.{f[name]['signature']} TO service_role;\n"
(root/'backend-logic/tests/fixtures/automaticDeletionLive-2026-11-06.sql').write_text(fixture)
print('Migration, rollback and exact catalog fixture written')
