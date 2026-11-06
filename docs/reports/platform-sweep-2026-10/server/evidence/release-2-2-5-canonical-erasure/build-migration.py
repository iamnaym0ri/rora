from pathlib import Path
import json
root=Path(__file__).resolve().parents[6]
# Resolve only the operator checkout, never any shared checkout.
root=Path('/home/iamnaym0ri/rora-ps-release22/wt')
evidence=Path(__file__).resolve().parent
catalog=json.loads((evidence/'guard-catalog.json').read_text())
old={x['signature']:x for x in catalog['functions']}
purge=old['purge_account_database_v2(bigint,uuid,jsonb,text)']['definition']
finalizer=old['finalize_deleted_owner_verses(bigint)']['definition']
history=old['variant_config_reject_mutation()']['definition']
checks='\n'.join(f"DO $$ BEGIN IF md5(pg_get_functiondef('public.{sig}'::regprocedure))<>'{x['md5']}' THEN RAISE EXCEPTION 'migration_42_{sig.split('(')[0]}_drift'; END IF; END $$;" for sig,x in old.items())
trigger_checks='\n'.join("DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public."+t['table_name']+"'::regclass AND tgname='"+t['name']+"' AND tgenabled='O' AND pg_get_triggerdef(oid)="+"'"+t['definition'].replace("'","''")+"'"+") THEN RAISE EXCEPTION 'migration_42_trigger_shape_drift'; END IF; END $$;" for t in catalog['triggers'] if t['name'] in ['verse_config_revisions_append_only','verse_events_append_only','verses_builder_config_freeze'])
intro='''-- Migration 42: owner-approved REVIEW CANDIDATE ONLY. Do not apply before approval.
-- Claim-bound anonymisation of canonical actor columns; no history row/content deletion.
-- VL018 is not replaced. VL099 retains its refusal except the exact subject actor->NULL.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.account_deletion_requests,public.verses,public.verse_configs,
 public.verse_config_revisions,public.verse_events IN ACCESS EXCLUSIVE MODE;
'''+checks+'\n'+trigger_checks+'''
DO $$ BEGIN
 IF current_user<>pg_get_userbyid((SELECT proowner FROM pg_proc WHERE oid='public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure))
 THEN RAISE EXCEPTION 'migration_42_owner_mismatch'; END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgenabled='O' AND
  ((tgrelid='public.verse_config_revisions'::regclass AND tgname='verse_config_revisions_append_only' AND tgfoid='public.variant_config_reject_mutation()'::regprocedure)
   OR(tgrelid='public.verse_events'::regclass AND tgname='verse_events_append_only' AND tgfoid='public.variant_config_reject_mutation()'::regprocedure)
   OR(tgrelid='public.verses'::regclass AND tgname='verses_builder_config_freeze' AND tgfoid='public.variant_config_guard_builder_config()'::regprocedure)))<>3
 THEN RAISE EXCEPTION 'migration_42_guard_trigger_drift'; END IF;
END $$;
-- This is an uncommitted capability, not a retained request log. The purge
-- inserts then removes its row within one function call; errors roll it back.
-- The API cannot mint one. A caller-controlled SET LOCAL value alone is useless.
CREATE TABLE public.canonical_erasure_context (
 nonce uuid PRIMARY KEY,
 backend_pid integer NOT NULL,
 transaction_id bigint NOT NULL,
 request_id bigint NOT NULL REFERENCES public.account_deletion_requests(id),
 subject_id bigint NOT NULL,
 claim_hash bytea NOT NULL CHECK(octet_length(claim_hash)=32),
 UNIQUE(backend_pid,transaction_id)
);
COMMENT ON TABLE public.canonical_erasure_context IS
 'Internal transaction-only purge capability: no row survives a successful or failed call. No request content or raw claim token. API SELECT-only for runtime proof; no client access.';
ALTER TABLE public.canonical_erasure_context ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canonical_erasure_context FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.canonical_erasure_context FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.canonical_erasure_context TO service_role;
CREATE FUNCTION public.canonical_erasure_subject_v1()
RETURNS bigint LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT c.subject_id FROM public.canonical_erasure_context c
 JOIN public.account_deletion_requests r ON r.id=c.request_id
 WHERE c.nonce::text=current_setting('rora.canonical_erasure',true)
  AND c.backend_pid=pg_backend_pid() AND c.transaction_id=txid_current()
  AND r.status='purging' AND r.cleanup_user_id=c.subject_id
  AND r.purge_after<=clock_timestamp() AND r.lease_until>clock_timestamp()
  AND c.claim_hash=sha256(convert_to(r.claim_token::text,'UTF8'))
$$;
REVOKE ALL ON FUNCTION public.canonical_erasure_subject_v1() FROM PUBLIC,anon,authenticated,service_role;

-- Reuse the reviewed identifying-text matcher. Typed IDs are checked only in
-- identity fields, not arbitrary numeric counts. No content is emitted/stored.
CREATE FUNCTION public.canonical_erasure_payload_sensitive_v1(value jsonb,p_user bigint,p_subs bigint[],p_handle text,p_email text,p_name text,p_refs text[],p_identity text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,public AS $$
DECLARE pair record; piece jsonb; k text; kind text; words text;
BEGIN
 IF value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(value)='object' THEN
  FOR pair IN SELECT * FROM jsonb_each(value) LOOP
   k:=lower(replace(pair.key,'_',''));
   kind:=CASE WHEN k IN ('userid','userids','actorid','actorids','ownerid','ownerids','subjectid','subjectids','actoruserid','owneruserid','targetuserid','subjectuserid','linkeduserid','recipientuserid','senderuserid','updatedby','proposedby','approvedby','createdbyuserid') THEN 'user'
    WHEN k IN ('subaccountid','subaccountids','personaid','personaids','versesubaccountid','sendersubaccountid','createdbysubaccountid') THEN 'persona' END;
   IF public.deletion_text_names_subject_v1(pair.key,p_handle,p_email,p_name)
    OR public.canonical_erasure_payload_sensitive_v1(pair.value,p_user,p_subs,p_handle,p_email,p_name,p_refs,kind) THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(value)='array' THEN
  FOR piece IN SELECT * FROM jsonb_array_elements(value) LOOP
   IF public.canonical_erasure_payload_sensitive_v1(piece,p_user,p_subs,p_handle,p_email,p_name,p_refs,p_identity) THEN RETURN true; END IF;
  END LOOP;
 ELSE
  words:=value#>>'{}';
  IF (p_identity='user' AND words=p_user::text)
   OR(p_identity='persona' AND words=ANY(SELECT x::text FROM unnest(p_subs) x)) THEN RETURN true; END IF;
  IF jsonb_typeof(value)='string' AND (public.deletion_text_names_subject_v1(words,p_handle,p_email,p_name)
   OR EXISTS(SELECT 1 FROM unnest(p_refs) ref WHERE length(ref)>8 AND strpos(words,ref)>0)) THEN RETURN true; END IF;
 END IF;
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.canonical_erasure_payload_sensitive_v1(jsonb,bigint,bigint[],text,text,text,text[],text) FROM PUBLIC,anon,authenticated,service_role;

-- Existing config writers behave as before outside this private purge scope.
-- Within it even config rows permit only the subject's updated_by -> NULL.
CREATE FUNCTION public.canonical_erasure_guard_config_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF coalesce(current_setting('rora.canonical_erasure',true),'')<>'' THEN
  IF OLD.updated_by IS NULL OR OLD.updated_by IS DISTINCT FROM public.canonical_erasure_subject_v1()
   OR NEW.updated_by IS NOT NULL OR (to_jsonb(NEW)-'updated_by') IS DISTINCT FROM (to_jsonb(OLD)-'updated_by')
  THEN RAISE EXCEPTION 'canonical_erasure_actor_only' USING ERRCODE='VL099'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.canonical_erasure_guard_config_v1() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER verse_configs_erasure_actor_only BEFORE UPDATE ON public.verse_configs
 FOR EACH ROW EXECUTE FUNCTION public.canonical_erasure_guard_config_v1();
'''
needle="BEGIN\n  RAISE EXCEPTION"
assert needle in history
history=history.replace(needle,"""BEGIN
  IF TG_OP='UPDATE' AND TG_RELID IN ('public.verse_config_revisions'::regclass,'public.verse_events'::regclass) THEN
    IF OLD.actor_id IS NOT NULL AND OLD.actor_id=public.canonical_erasure_subject_v1()
      AND NEW.actor_id IS NULL AND (to_jsonb(NEW)-'actor_id')=(to_jsonb(OLD)-'actor_id')
    THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION""",1)
needle=" PERFORM set_config('rora.lifecycle_transition','yes',true);"
assert needle in finalizer
finalizer=finalizer.replace(needle,""" -- Only the validated purge may preserve a canonical owner's frozen builder.
 IF EXISTS(SELECT 1 FROM public.verses v JOIN public.verse_configs c ON c.verse_id=v.verse_id
  WHERE v.owner_user_id=p_user_id AND NOT v.is_predefined AND c.config_authority='canonical')
  AND public.canonical_erasure_subject_v1() IS DISTINCT FROM p_user_id
 THEN RAISE EXCEPTION 'canonical_erasure_claim_required'; END IF;
"""+needle,1)
needle="builder_config='{}',compiled_payload='{}'"
assert needle in finalizer
finalizer=finalizer.replace(needle,"""builder_config=CASE WHEN EXISTS(SELECT 1 FROM public.verse_configs c
   WHERE c.verse_id=verses.verse_id AND c.config_authority='canonical') THEN builder_config ELSE '{}'::jsonb END,compiled_payload='{}'""",1)
# All ordinary finalizer effects and lifecycle statuses are unchanged.
purge=purge.replace('staff_inventory jsonb;','staff_inventory jsonb; erasure_nonce uuid; prior_marker text; subject_handle text; subject_name text; subject_email text;',1)
purge=purge.replace(" uid:=r.cleanup_user_id;",""" uid:=r.cleanup_user_id;
 IF uid IS NULL OR r.purge_after>clock_timestamp() OR r.lease_until IS NULL OR r.lease_until<=clock_timestamp()
 THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 -- Do not reinterpret an arbitrary manifest as a canonical write capability.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_manifest) x WHERE x->>'table' IN ('verse_configs','verse_config_revisions','verse_events')
  AND (x->>'column' IS DISTINCT FROM CASE WHEN x->>'table'='verse_configs' THEN 'updated_by' ELSE 'actor_id' END
   OR x->>'disposition' IS DISTINCT FROM 'anonymise'))
 THEN RAISE EXCEPTION 'canonical_actor_disposition_required'; END IF;""",1)
needle=" UPDATE verses SET builder_config=remove_owned_media_references"
safety=""" -- Preserve canonical content only after the subject/media inventory is clear.
 -- Includes history in other Verses authored by this person. Allowed relational
 -- actor columns are omitted; every other value and the revision chain stay.
 SELECT username,name,coalesce(nullif(btrim(p_subject_email),''),email)
 INTO subject_handle,subject_name,subject_email FROM public.rora WHERE id=uid;
 FOR f IN
  SELECT 'verses' surface,jsonb_build_object('builder_config',v.builder_config,'compiled_payload',v.compiled_payload,'governance',v.governance) document
   FROM public.verses v JOIN public.verse_configs c ON c.verse_id=v.verse_id
   WHERE v.owner_user_id=uid AND NOT v.is_predefined AND c.config_authority='canonical'
  UNION ALL SELECT 'verse_configs',to_jsonb(c)-'updated_by' FROM public.verse_configs c
   WHERE c.updated_by=uid OR c.verse_id IN(SELECT verse_id FROM public.verses WHERE owner_user_id=uid)
  UNION ALL SELECT 'verse_config_revisions',to_jsonb(h)-'actor_id' FROM public.verse_config_revisions h
   WHERE h.actor_id=uid OR h.verse_id IN(SELECT verse_id FROM public.verses WHERE owner_user_id=uid)
  UNION ALL SELECT 'verse_events',to_jsonb(h)-'actor_id' FROM public.verse_events h
   WHERE h.actor_id=uid OR h.verse_id IN(SELECT verse_id FROM public.verses WHERE owner_user_id=uid)
 LOOP
  IF public.canonical_erasure_payload_sensitive_v1(f.document,uid,subs,subject_handle,subject_email,subject_name,owned_refs)
  THEN RAISE EXCEPTION 'canonical_erasure_content_review_required: %',f.surface; END IF;
 END LOOP;
"""
assert needle in purge;purge=purge.replace(needle,safety+needle,1)
needle=' PERFORM finalize_deleted_owner_verses(uid);'
scoped=""" -- The nonce is transaction-local and backed by an uncommitted, owner-only
 -- capability. Matching a claim token or forging SET LOCAL alone cannot mint it.
 erasure_nonce:=gen_random_uuid();
 prior_marker:=coalesce(current_setting('rora.canonical_erasure',true),'');
 INSERT INTO public.canonical_erasure_context(nonce,backend_pid,transaction_id,request_id,subject_id,claim_hash)
 VALUES(erasure_nonce,pg_backend_pid(),txid_current(),r.id,uid,sha256(convert_to(p_token::text,'UTF8')));
 PERFORM set_config('rora.canonical_erasure',erasure_nonce::text,true);
 PERFORM finalize_deleted_owner_verses(uid);
 FOR f IN SELECT * FROM (VALUES ('verse_configs','updated_by'),('verse_config_revisions','actor_id'),('verse_events','actor_id')) pairs(table_name,column_name) LOOP
  EXECUTE format('UPDATE public.%I SET %I=NULL WHERE %I=$1',f.table_name,f.column_name,f.column_name) USING uid;
  GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_array(jsonb_build_object('table',f.table_name,'column',f.column_name,'rows',n));
 END LOOP;
 DELETE FROM public.canonical_erasure_context WHERE nonce=erasure_nonce;
 PERFORM set_config('rora.canonical_erasure',prior_marker,true);
"""
assert needle in purge;purge=purge.replace(needle,scoped,1)
needle="  -- The existing account trigger gathers persona/post IDs before removing"
purge=purge.replace(needle,"""  -- These three fixed actor dispositions were completed in the private scope.
  IF e->>'table' IN ('verse_configs','verse_config_revisions','verse_events') THEN CONTINUE; END IF;
"""+needle,1)
forward=intro+'\n'+history+';\n'+finalizer+';\n'+purge+''';
NOTIFY pgrst,'reload schema';
COMMIT;
'''
path=root/'backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.sql'
path.write_text(forward)
# Rollback guards are filled from the disposable database's actual pg_get_functiondef.
post=evidence/'post-function-hashes.json'
if post.exists():
 hashes=json.loads(post.read_text())
 checks='\n'.join(f"DO $$ BEGIN IF md5(pg_get_functiondef('public.{sig}'::regprocedure))<>'{h}' THEN RAISE EXCEPTION 'rollback_42_function_drift'; END IF; END $$;" for sig,h in hashes.items())
 rollback='''-- Restores prior function authority; never restores erased identities or deletes history.
-- Keep the empty context table and revoked internal helpers; no evidence is dropped.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.account_deletion_requests,public.verses,public.verse_configs,
 public.verse_config_revisions,public.verse_events,public.canonical_erasure_context IN ACCESS EXCLUSIVE MODE;
'''+checks+'''
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.canonical_erasure_context) THEN RAISE EXCEPTION 'rollback_42_context_not_empty'; END IF; END $$;
DROP TRIGGER verse_configs_erasure_actor_only ON public.verse_configs;
'''+ '\n'.join(old[s]['definition']+';' for s in ['variant_config_reject_mutation()','finalize_deleted_owner_verses(bigint)','purge_account_database_v2(bigint,uuid,jsonb,text)'])+'''
REVOKE ALL ON public.canonical_erasure_context FROM PUBLIC,anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
'''
 path.with_suffix('.rollback.sql').write_text(rollback)
print('Generated forward migration'+(' and guarded rollback' if post.exists() else '; rollback awaits disposable postimage hashes')+'. Not applied to production.')
