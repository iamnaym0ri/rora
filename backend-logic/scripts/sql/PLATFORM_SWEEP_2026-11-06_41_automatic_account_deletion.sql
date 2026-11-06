-- Owner addendum, 6 Nov 2026. Sensitive: automatic erasure, record retention,
-- admin/root verification. Apply after 40 and coordinator approval, before API.
-- No existing rows rewritten. Rollback preserves verification evidence.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN IF md5(pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure))<>'23e9e5ff551b241c79fca871ba4a4d31' THEN RAISE EXCEPTION 'migration_41_purge_account_database_v2_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.finish_account_purge_v2(bigint,uuid)'::regprocedure))<>'3d6a6253f67e3e88d34ce72c25a8d81c' THEN RAISE EXCEPTION 'migration_41_finish_account_purge_v2_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.account_child_safety_hold_v1(bigint)'::regprocedure))<>'027fc3674abe7261131ba06d757349bb' THEN RAISE EXCEPTION 'migration_41_account_child_safety_hold_v1_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.admin_privacy_candidates_internal_v1(bigint,text)'::regprocedure))<>'32fc4733ed039733a84a4cbe219353a4' THEN RAISE EXCEPTION 'migration_41_admin_privacy_candidates_internal_v1_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.admin_record_hash_v1(text,text)'::regprocedure))<>'f6cabebb939d961bf4d4774b09bf9a52' THEN RAISE EXCEPTION 'migration_41_admin_record_hash_v1_drift'; END IF; END $$;
CREATE TABLE public.account_deletion_verifications (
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
-- Match complete identifying text, not a handle embedded in an unrelated word.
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
CREATE OR REPLACE FUNCTION public.purge_account_database_v2(p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r account_deletion_requests; e jsonb; uid bigint; subs bigint[]; posts bigint[]; report jsonb:='[]'; f record; n integer; owned_refs text[]; staff_inventory jsonb;
BEGIN
 SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 uid:=r.cleanup_user_id;
 -- Prevent an identifiable record from appearing between the assessment and
 -- account removal. Bounded runner lock timeouts make a conflict retryable.
 LOCK TABLE user_case_notes,privilege_audit_log,platform_audience_daily IN SHARE ROW EXCLUSIVE MODE;
 -- Automatic disposition replaces both pre-purge review gates (owner, 6 Nov).
 IF account_child_safety_hold_v1(uid) IS NOT NULL THEN RAISE EXCEPTION 'child_safety_legal_hold'; END IF;
 staff_inventory:=dispose_account_admin_records_v1(uid,p_subject_email);
 IF (SELECT count(*) FROM account_cleanup_steps WHERE request_id=r.id AND step IN ('media','derived_data','retained_copies') AND status='succeeded')<>3
 THEN RAISE EXCEPTION 'cleanup_prerequisites_incomplete'; END IF;
 -- Detect a newly introduced FK instead of allowing a cascade to choose its
 -- meaning. Verify against the actual schema in the same purge transaction.
 FOR f IN SELECT c.relname AS table_name,a.attname AS column_name FROM pg_constraint k
 JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace ns ON ns.oid=c.relnamespace
 JOIN unnest(k.conkey) ck ON true JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=ck
 WHERE k.contype='f' AND k.confrelid='public.rora'::regclass AND ns.nspname='public'
 LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_manifest) x WHERE x->>'table'=f.table_name AND x->>'column'=f.column_name)
  THEN RAISE EXCEPTION 'unclassified_account_reference: %.%',f.table_name,f.column_name; END IF;
 END LOOP;
 SELECT coalesce(array_agg(id),'{}') INTO subs FROM verse_sub_accounts WHERE user_id=uid;
 SELECT coalesce(array_agg(id),'{}') INTO posts FROM rora_posts WHERE user_id=uid OR verse_subaccount_id=ANY(subs);
 SELECT coalesce(array_agg(ref),'{}') INTO owned_refs FROM (
  SELECT id::text ref FROM owned_media_objects WHERE owner_user_id=uid
  UNION SELECT object_key FROM owned_media_objects WHERE owner_user_id=uid
  UNION SELECT unnest(legacy_urls) FROM owned_media_objects WHERE owner_user_id=uid
  UNION SELECT storage_object_key FROM channel_hub_attachment_stages WHERE actor_user_id=uid
  UNION SELECT storage_object_key FROM verse_resources WHERE created_by_user_id=uid OR created_by_subaccount_id=ANY(subs)
  UNION SELECT id::text FROM verse_resources WHERE created_by_user_id=uid OR created_by_subaccount_id=ANY(subs)
 ) x WHERE ref IS NOT NULL;
 UPDATE verses SET builder_config=remove_owned_media_references(builder_config,owned_refs),compiled_payload=remove_owned_media_references(compiled_payload,owned_refs)
 WHERE owner_user_id IS DISTINCT FROM uid AND NOT is_predefined;
 -- Orphaned replies retain only their author's content, without a deleted
 -- author's body/identity. Never cascade a whole conversation or reply tree.
 UPDATE rora_comments SET parent_comment_id=NULL WHERE user_id<>uid AND parent_comment_id IN
  (SELECT id FROM rora_comments WHERE user_id=uid OR verse_subaccount_id=ANY(subs));
 UPDATE rora_comments SET post_id=NULL WHERE user_id<>uid AND post_id=ANY(posts);
 UPDATE verse_sub_accounts SET acc_settings=coalesce(acc_settings,'{}')-'dm_threads'
 WHERE id IN (SELECT subaccount_id FROM dm_members WHERE thread_id IN (SELECT thread_id FROM dm_messages WHERE sender_subaccount_id=ANY(subs))) AND user_id<>uid AND NOT account_is_hidden(user_id);
 UPDATE dm_threads SET created_by_subaccount_id=NULL WHERE created_by_subaccount_id=ANY(subs);
 UPDATE dm_threads SET last_message_text=NULL,last_sender_subaccount_id=NULL WHERE last_sender_subaccount_id=ANY(subs);
 UPDATE dm_messages SET reply_to_message_id=NULL WHERE sender_subaccount_id<>ALL(subs) AND reply_to_message_id IN
  (SELECT id FROM dm_messages WHERE sender_subaccount_id=ANY(subs));
 UPDATE verse_chat_messages SET reply_to_message_id=NULL WHERE sender_subaccount_id<>ALL(subs) AND reply_to_message_id IN
  (SELECT id FROM verse_chat_messages WHERE sender_subaccount_id=ANY(subs));
 -- Other members' board notes remain; the removed post link has no body.
 UPDATE verse_board_items SET post_id=NULL WHERE post_id=ANY(posts) AND added_by_subaccount_id<>ALL(subs);
 DELETE FROM verse_resources WHERE created_by_user_id=uid OR created_by_subaccount_id=ANY(subs);
 DELETE FROM verse_seed_asset_events WHERE subaccount_id=ANY(subs);
 DELETE FROM moderation_media_jobs WHERE user_id=uid OR subaccount_id=ANY(subs);
 DELETE FROM verse_hearth_drops WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_open_hours_streaks WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_presence_traces WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_prompt_response_reactions WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_prompt_responses WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_tracker_snapshots WHERE subaccount_id=ANY(subs);
 UPDATE verse_resource_links SET created_by_subaccount_id=NULL WHERE created_by_subaccount_id=ANY(subs);

 DELETE FROM verse_embedding_jobs WHERE post_id=ANY(posts);
 DELETE FROM verse_feed_post_features WHERE post_id=ANY(posts);
 DELETE FROM verse_feed_events WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_feed_user_profiles WHERE subaccount_id=ANY(subs);
 DELETE FROM verse_search_history WHERE sub_acc_id=ANY(subs);
 DELETE FROM verse_activity_events WHERE recipient_sub_acc_id=ANY(subs) OR actor_sub_acc_id=ANY(subs);
 -- Keep body-free call topology only where another person's participation
 -- needs it; purge the departing identity from both creator fields.
 UPDATE call_sessions SET creator_user_id=NULL,creator_subaccount_id=NULL
 WHERE creator_user_id=uid OR creator_subaccount_id=ANY(subs);
 DELETE FROM account_lifecycle_notices WHERE recipient_id=uid;
 DELETE FROM session WHERE sess::jsonb->'user'->>'id'=uid::text;
 -- VERSE-B6S2 S2-DEL-01: rows ABOUT the departing member (owner notes, member
 -- moderation) keep the event and lose the member: both ids and any note text.
 UPDATE verse_audit_events
    SET metadata = (coalesce(metadata, '{}'::jsonb) - ARRAY['target_user_id', 'target_subaccount_id', 'note'])
                   || jsonb_build_object('target_erased', true)
  WHERE metadata->>'target_user_id' = uid::text
     OR metadata->>'target_subaccount_id' = ANY(SELECT s::text FROM unnest(subs) AS s);
 PERFORM finalize_deleted_owner_verses(uid);
 FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)
  ORDER BY CASE WHEN value->>'disposition'='anonymise' THEN 0 ELSE 1 END
 LOOP
  -- The existing account trigger gathers persona/post IDs before removing
  -- them. Removing either early would lose non-FK cleanup paths on retry.
  IF e->>'table' IN ('account_deletion_requests','account_erasure_ledger','verses','rora_posts','verse_sub_accounts') OR e->>'disposition'='cascade' THEN CONTINUE; END IF;
  IF e->>'disposition'='anonymise' THEN
   EXECUTE format('UPDATE public.%I SET %I=NULL WHERE %I=$1',e->>'table',e->>'column',e->>'column') USING uid;
  ELSIF e->>'disposition'='purge' THEN
   EXECUTE format('DELETE FROM public.%I WHERE %I=$1',e->>'table',e->>'column') USING uid;
  ELSE RAISE EXCEPTION 'invalid_manifest_disposition'; END IF;
  GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_array(jsonb_build_object('table',e->>'table','column',e->>'column','rows',n));
 END LOOP;
 -- The reviewed trigger now sees intact ID sets and detached independent
 -- contributions. Any remaining FK or trigger failure rolls back all DB work.
 DELETE FROM rora WHERE id=uid;
 -- Anonymisation changes retained record hashes. Refresh only records this
 -- transaction retained, without extending their original retention clocks.
 UPDATE admin_record_controls c SET content_hash=admin_record_hash_v1(c.record_kind,c.record_key)
 WHERE c.state<>'removed' AND uid=ANY(c.subject_ids) AND c.record_kind IN ('note','audit');
 -- This is evidence in preparation, not a completed verification item yet.
 INSERT INTO account_deletion_verifications(request_id,inventory)
 VALUES(r.id,jsonb_build_object('staff_records',staff_inventory))
 ON CONFLICT(request_id) DO NOTHING;
 RETURN report;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.finish_account_purge_v2(p_request_id bigint, p_token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r account_deletion_requests;
BEGIN
 SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 IF (SELECT count(*) FROM account_cleanup_steps WHERE request_id=r.id AND status='succeeded')<>5
 THEN RAISE EXCEPTION 'cleanup_incomplete'; END IF;
 IF EXISTS(SELECT 1 FROM rora WHERE id=r.cleanup_user_id) THEN RAISE EXCEPTION 'account_not_erased'; END IF;
 INSERT INTO account_erasure_ledger(user_id,request_id) VALUES(r.cleanup_user_id,r.id) ON CONFLICT DO NOTHING;
 UPDATE account_deletion_requests SET status='purged',purged_at=clock_timestamp(),user_id=NULL,
 cleanup_user_id=NULL,requested_from=NULL,reason_code=NULL,additional_info=NULL,plan_snapshot='{}',
 claim_token=NULL,lease_until=NULL,last_error_code=NULL WHERE id=r.id;
 -- Committed with completion; a worker crash cannot lose the verification.
 INSERT INTO account_deletion_verifications(request_id,completed_at,inventory)
 VALUES(r.id,clock_timestamp(),'{}')
 ON CONFLICT(request_id) DO UPDATE SET completed_at=excluded.completed_at;
 UPDATE account_deletion_verifications SET inventory=inventory||jsonb_build_object(
   'cleanup_steps',(SELECT jsonb_object_agg(step,status) FROM account_cleanup_steps WHERE request_id=r.id),
   'backups','unknown','provider_derivatives','unknown','historical_copies','unknown')
 WHERE request_id=r.id;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.record_deletion_verification_v1(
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
NOTIFY pgrst,'reload schema';
COMMIT;
