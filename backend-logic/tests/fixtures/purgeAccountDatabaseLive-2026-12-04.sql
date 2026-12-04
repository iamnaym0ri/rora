-- Read-only catalog capture, production data plane, 2026-12-04 (#2962). Function body only; no rows. Read as text by
-- verseFeedEventsErasure.pgproof.mjs, never executed.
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
