-- Migration 42: owner-approved REVIEW CANDIDATE ONLY. Do not apply before approval.
-- Claim-bound anonymisation of canonical actor columns; no history row/content deletion.
-- VL018 is not replaced. VL099 retains its refusal except the exact subject actor->NULL.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.account_deletion_requests,public.verses,public.verse_configs,
 public.verse_config_revisions,public.verse_events IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN IF md5(pg_get_functiondef('public.finalize_deleted_owner_verses(bigint)'::regprocedure))<>'95f85886d889b0d181a587fd8724d099' THEN RAISE EXCEPTION 'migration_42_finalize_deleted_owner_verses_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure))<>'300b6d275b5cc2390ce151137a0119c8' THEN RAISE EXCEPTION 'migration_42_purge_account_database_v2_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.variant_config_guard_builder_config()'::regprocedure))<>'c789148c1d7ed74eb5d8b787298436b5' THEN RAISE EXCEPTION 'migration_42_variant_config_guard_builder_config_drift'; END IF; END $$;
DO $$ BEGIN IF md5(pg_get_functiondef('public.variant_config_reject_mutation()'::regprocedure))<>'c50241768712b1ec935859525b668d60' THEN RAISE EXCEPTION 'migration_42_variant_config_reject_mutation_drift'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.verse_config_revisions'::regclass AND tgname='verse_config_revisions_append_only' AND tgenabled='O' AND pg_get_triggerdef(oid)='CREATE TRIGGER verse_config_revisions_append_only BEFORE DELETE OR UPDATE ON public.verse_config_revisions FOR EACH ROW EXECUTE FUNCTION variant_config_reject_mutation()') THEN RAISE EXCEPTION 'migration_42_trigger_shape_drift'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.verse_events'::regclass AND tgname='verse_events_append_only' AND tgenabled='O' AND pg_get_triggerdef(oid)='CREATE TRIGGER verse_events_append_only BEFORE DELETE OR UPDATE ON public.verse_events FOR EACH ROW EXECUTE FUNCTION variant_config_reject_mutation()') THEN RAISE EXCEPTION 'migration_42_trigger_shape_drift'; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.verses'::regclass AND tgname='verses_builder_config_freeze' AND tgenabled='O' AND pg_get_triggerdef(oid)='CREATE TRIGGER verses_builder_config_freeze BEFORE UPDATE ON public.verses FOR EACH ROW EXECUTE FUNCTION variant_config_guard_builder_config()') THEN RAISE EXCEPTION 'migration_42_trigger_shape_drift'; END IF; END $$;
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

CREATE OR REPLACE FUNCTION public.variant_config_reject_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  IF TG_OP='UPDATE' AND TG_RELID IN ('public.verse_config_revisions'::regclass,'public.verse_events'::regclass) THEN
    IF OLD.actor_id IS NOT NULL AND OLD.actor_id=public.canonical_erasure_subject_v1()
      AND NEW.actor_id IS NULL AND (to_jsonb(NEW)-'actor_id')=(to_jsonb(OLD)-'actor_id')
    THEN RETURN NEW; END IF;
  END IF;
  RAISE EXCEPTION 'append_only: % is not permitted on % (Config Core history is immutable)',
    TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'VL099';
END;
$function$
;
CREATE OR REPLACE FUNCTION public.finalize_deleted_owner_verses(p_user_id bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status='purging') THEN
   RAISE EXCEPTION 'purge_not_claimed';
 END IF;
 -- Only the validated purge may preserve a canonical owner's frozen builder.
 IF EXISTS(SELECT 1 FROM public.verses v JOIN public.verse_configs c ON c.verse_id=v.verse_id
  WHERE v.owner_user_id=p_user_id AND NOT v.is_predefined AND c.config_authority='canonical')
  AND public.canonical_erasure_subject_v1() IS DISTINCT FROM p_user_id
 THEN RAISE EXCEPTION 'canonical_erasure_claim_required'; END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 DELETE FROM profile_verse_publications WHERE owner_user_id=p_user_id;
 UPDATE verses SET owner_user_id=NULL,status='archived',builder_config=CASE WHEN EXISTS(SELECT 1 FROM public.verse_configs c
   WHERE c.verse_id=verses.verse_id AND c.config_authority='canonical') THEN builder_config ELSE '{}'::jsonb END,compiled_payload='{}',governance='{}' WHERE owner_user_id=p_user_id AND NOT is_predefined;
 GET DIAGNOSTICS n=ROW_COUNT;
 UPDATE verse_dormancy_records SET owner_user_id=NULL,resolved_at=clock_timestamp(),resolution='owner_deleted'
 WHERE owner_user_id=p_user_id AND lifecycle_kind='deletion' AND resolved_at IS NULL;
 RETURN n;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.purge_account_database_v2(p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r account_deletion_requests; e jsonb; uid bigint; subs bigint[]; posts bigint[]; report jsonb:='[]'; f record; n integer; owned_refs text[]; staff_inventory jsonb; erasure_nonce uuid; prior_marker text; subject_handle text; subject_name text; subject_email text;
BEGIN
 SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 uid:=r.cleanup_user_id;
 IF uid IS NULL OR r.purge_after>clock_timestamp() OR r.lease_until IS NULL OR r.lease_until<=clock_timestamp()
 THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 -- Do not reinterpret an arbitrary manifest as a canonical write capability.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_manifest) x WHERE x->>'table' IN ('verse_configs','verse_config_revisions','verse_events')
  AND (x->>'column' IS DISTINCT FROM CASE WHEN x->>'table'='verse_configs' THEN 'updated_by' ELSE 'actor_id' END
   OR x->>'disposition' IS DISTINCT FROM 'anonymise'))
 THEN RAISE EXCEPTION 'canonical_actor_disposition_required'; END IF;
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
 -- Preserve canonical content only after the subject/media inventory is clear.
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
 -- The nonce is transaction-local and backed by an uncommitted, owner-only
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

 FOR e IN SELECT value FROM jsonb_array_elements(p_manifest)
  ORDER BY CASE WHEN value->>'disposition'='anonymise' THEN 0 ELSE 1 END
 LOOP
  -- These three fixed actor dispositions were completed in the private scope.
  IF e->>'table' IN ('verse_configs','verse_config_revisions','verse_events') THEN CONTINUE; END IF;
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
NOTIFY pgrst,'reload schema';
COMMIT;
