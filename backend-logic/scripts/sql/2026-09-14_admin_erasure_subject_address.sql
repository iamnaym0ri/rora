-- STAFF-RECORD ERASURE REVIEW RECEIVES THE SUBJECT'S ADDRESS
--
-- Before an account is erased, assert_admin_erasure_ready_v1 lists staff notes
-- and privileged audit rows that identify the person — by id, handle, name or
-- email address — and requires each to be erased, cleared or under a reviewed
-- hold. The operator's review (admin_privacy_candidates_v1 and
-- apply_admin_record_review_v1) uses the same list.
--
-- The list read the address from `rora.email`. Once readable addresses are
-- retired (protected-data rollout step 9) that column is NULL, so a note that
-- names someone only by email address would stop being listed: erasure could
-- pass it by, and the operator could not even select it for review. The
-- prepared sealed-phase SQL also added a second overload of the internal list,
-- which made every one-argument call ambiguous and stopped every purge.
--
-- Each function now takes the address as an optional last argument, supplied by
-- the service-role caller that opened the sealed copy (the account cleanup
-- worker and the restricted admin-records tool). Old signatures are dropped so
-- no call is ambiguous; callers that pass nothing behave exactly as before,
-- while the readable column still exists. Grants are restored as they were.

DROP FUNCTION IF EXISTS public.admin_privacy_candidates_internal_v1(bigint);
DROP FUNCTION IF EXISTS public.admin_privacy_candidates_internal_v1(bigint, text);
DROP FUNCTION IF EXISTS public.admin_privacy_candidates_v1(uuid, uuid, bigint);
DROP FUNCTION IF EXISTS public.apply_admin_record_review_v1(uuid, uuid, bigint, text, text, text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.assert_admin_erasure_ready_v1(bigint, uuid);
DROP FUNCTION IF EXISTS public.purge_account_database_v2(bigint, uuid, jsonb);

CREATE OR REPLACE FUNCTION public.admin_privacy_candidates_internal_v1(p_user bigint, p_email text DEFAULT NULL)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE handle text; address text; full_name text;
BEGIN
 -- A sealed account keeps no readable address: the service-role caller that
 -- opened it passes it in. It is used only for this matching and never stored.
 SELECT username,coalesce(nullif(btrim(p_email),''),email),name INTO handle,address,full_name FROM rora WHERE id=p_user;
 -- These are INTERNAL review candidates, never a user-delivery payload.
 -- Include unlinked notes/text matches and account-linked audit metadata.
 RETURN QUERY SELECT jsonb_build_object('kind','note','key',n.id::text,'record',to_jsonb(n),'hash',encode(extensions.digest(to_jsonb(n)::text,'sha256'),'hex'))
 FROM user_case_notes n WHERE n.user_id=p_user
  OR (length(handle)>=3 AND strpos(lower(n.body),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(n.body),lower(address))>0)
  OR (length(full_name)>=4 AND strpos(lower(n.body),lower(full_name))>0)
  OR n.author_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='note' AND c.record_key=n.id::text AND p_user=ANY(c.subject_ids));
 RETURN QUERY SELECT jsonb_build_object('kind','audit','key',a.id::text,'record',to_jsonb(a),'hash',encode(extensions.digest(to_jsonb(a)::text,'sha256'),'hex'))
 FROM privilege_audit_log a WHERE (a.target_type='user' AND a.target_id=p_user::text)
  OR admin_json_mentions_subject_v1(a.payload,p_user,handle,address,full_name)
  OR admin_json_mentions_subject_v1(a.control_plane_actor,p_user,handle,address,full_name)
  OR a.actor_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR a.payload @> jsonb_build_object('userId',p_user) OR a.payload @> jsonb_build_object('user_id',p_user)
  OR a.payload @> jsonb_build_object('userId',p_user::text) OR a.payload @> jsonb_build_object('user_id',p_user::text)
  OR (length(handle)>=3 AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(address))>0)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='audit' AND c.record_key=a.id::text AND p_user=ANY(c.subject_ids));
 -- Exact historical aggregate contributions cannot be singled out. The review
 -- receives their scope and retention state, without disclosing other people.
 RETURN QUERY SELECT jsonb_build_object('kind','audience','key',d.day::text,'record',jsonb_build_object('day',d.day,'activity_recorded',d.activity_recorded,'review','restricted historical aggregate; individual contribution not recoverable'),
 'hash',encode(extensions.digest(to_jsonb(d)::text,'sha256'),'hex')) FROM platform_audience_daily d;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_privacy_candidates_v1(p_task uuid, p_actor uuid, p_user bigint, p_email text DEFAULT NULL)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review') THEN
  PERFORM assert_legal_admin_task_v1(p_task,p_actor,NULL,'retention_review');
 ELSE PERFORM assert_legal_admin_task_v1(p_task,p_actor,p_user,'privacy_request'); END IF;
 RETURN QUERY SELECT * FROM admin_privacy_candidates_internal_v1(p_user,p_email);
END $function$;

CREATE OR REPLACE FUNCTION public.apply_admin_record_review_v1(p_task uuid, p_actor uuid, p_user bigint, p_kind text, p_key text, p_expected_hash text, p_action text, p_replacement jsonb, p_control jsonb, p_email text DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE current_hash text; replacement_hash text; assessment text:=p_control->>'assessment_reference';
BEGIN
 IF EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review') THEN
  PERFORM assert_legal_admin_task_v1(p_task,p_actor,NULL,'retention_review');
 ELSE PERFORM assert_legal_admin_task_v1(p_task,p_actor,p_user,'privacy_request'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-record:'||p_kind||':'||p_key,0));
 IF p_kind='note' THEN PERFORM 1 FROM user_case_notes WHERE id::text=p_key FOR UPDATE;
 ELSIF p_kind='audit' THEN PERFORM 1 FROM privilege_audit_log WHERE id::text=p_key FOR UPDATE;
 ELSIF p_kind='audience' THEN PERFORM 1 FROM platform_audience_daily WHERE day::text=p_key FOR UPDATE;
 ELSE RAISE EXCEPTION 'unknown_admin_record_kind'; END IF;
 current_hash:=admin_record_hash_v1(p_kind,p_key);
 IF current_hash IS NULL OR p_expected_hash IS DISTINCT FROM current_hash THEN RAISE EXCEPTION 'admin_record_changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review')
 AND NOT EXISTS(SELECT 1 FROM admin_privacy_candidates_v1(p_task,p_actor,p_user,p_email) c WHERE c->>'kind'=p_kind AND c->>'key'=p_key)
 THEN RAISE EXCEPTION 'record_outside_request'; END IF;
 IF assessment IS NULL OR length(btrim(assessment))=0 THEN RAISE EXCEPTION 'assessment_reference_required'; END IF;
 IF p_action NOT IN ('hold','release_hold') AND EXISTS(SELECT 1 FROM admin_record_controls WHERE record_kind=p_kind AND record_key=p_key AND state='held') THEN RAISE EXCEPTION 'active_hold_requires_review'; END IF;
 IF p_action='remove' THEN
  IF EXISTS(SELECT 1 FROM admin_record_controls WHERE record_kind=p_kind AND record_key=p_key AND state='held' AND hold_until>clock_timestamp()) THEN RAISE EXCEPTION 'active_hold_requires_review'; END IF;
  IF p_kind='note' THEN DELETE FROM user_case_notes WHERE id::text=p_key;
  ELSIF p_kind='audit' THEN DELETE FROM privilege_audit_log WHERE id::text=p_key;
  ELSE DELETE FROM platform_audience_daily WHERE day::text=p_key; END IF;
 ELSIF p_action='redact' OR p_action='correct' THEN
  IF p_kind='note' AND jsonb_typeof(p_replacement->'body')='string' AND length(p_replacement->>'body') BETWEEN 1 AND 4000 THEN
   UPDATE user_case_notes SET body=p_replacement->>'body',edited_at=clock_timestamp() WHERE id::text=p_key;
  ELSIF p_kind='audit' AND jsonb_typeof(p_replacement->'payload')='object' THEN
   UPDATE privilege_audit_log SET payload=p_replacement->'payload',target_id=p_replacement->>'target_id',scope_ref=p_replacement->>'scope_ref',control_plane_actor=p_replacement->'control_plane_actor' WHERE id::text=p_key;
  ELSE RAISE EXCEPTION 'invalid_reviewed_replacement'; END IF;
 ELSIF p_action NOT IN ('retain','hold','release_hold') THEN RAISE EXCEPTION 'invalid_review_action'; END IF;
 replacement_hash:=admin_record_hash_v1(p_kind,p_key);
 INSERT INTO admin_record_controls(record_kind,record_key,subject_ids,state,purpose,assessment_reference,content_hash,review_due_at,expires_at,hold_reference,hold_until,hold_review_at)
 VALUES(p_kind,p_key,CASE WHEN p_action='remove' OR p_user IS NULL THEN '{}'::bigint[] ELSE ARRAY[p_user] END,
  CASE WHEN p_action='remove' THEN 'removed' WHEN p_action='hold' THEN 'held' WHEN p_action='redact' THEN 'cleared' ELSE 'reviewed' END,
  p_control->>'purpose',assessment,replacement_hash,(p_control->>'review_due_at')::timestamptz,(p_control->>'expires_at')::timestamptz,
  CASE WHEN p_action='hold' THEN p_control->>'hold_reference' END,
  CASE WHEN p_action='hold' THEN (p_control->>'hold_until')::timestamptz END,
  CASE WHEN p_action='hold' THEN (p_control->>'hold_review_at')::timestamptz END)
 ON CONFLICT(record_kind,record_key) DO UPDATE SET state=excluded.state,purpose=excluded.purpose,assessment_reference=excluded.assessment_reference,
  content_hash=excluded.content_hash,reviewed_at=clock_timestamp(),review_due_at=excluded.review_due_at,expires_at=excluded.expires_at,
  hold_reference=excluded.hold_reference,hold_until=excluded.hold_until,hold_review_at=excluded.hold_review_at,
  erasure_clearances=CASE WHEN p_action='remove' THEN '{}'::jsonb ELSE admin_record_controls.erasure_clearances END,
  subject_ids=CASE WHEN p_action='remove' THEN '{}'::bigint[] ELSE ARRAY(SELECT DISTINCT unnest(admin_record_controls.subject_ids||excluded.subject_ids)) END;
 -- A redaction/correction is NOT automatically a clearance for account
 -- erasure. Clearance is specific to this person, this body hash and a
 -- separately documented erasure assessment. Later edits invalidate it.
 IF p_control->>'erasure_cleared'='true' THEN
  IF p_user IS NULL OR p_action NOT IN ('redact','correct','retain','release_hold') OR replacement_hash IS NULL
   OR coalesce(length(btrim(p_control->>'erasure_review_reference')),0)=0 THEN RAISE EXCEPTION 'erasure_assessment_required'; END IF;
  UPDATE admin_record_controls SET erasure_clearances=erasure_clearances||jsonb_build_object(p_user::text,
   jsonb_build_object('hash',replacement_hash,'reference',p_control->>'erasure_review_reference')) WHERE record_kind=p_kind AND record_key=p_key;
 END IF;
 -- Evidence records the task/action only, never a copy of redacted text.
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT p_actor,tier,'admin_record_review','platform',p_task::text,jsonb_build_object('kind',p_kind,'action',p_action,'assessment',assessment) FROM privileged_accounts WHERE id=p_actor;
END $function$;

CREATE OR REPLACE FUNCTION public.assert_admin_erasure_ready_v1(p_request bigint, p_token uuid, p_subject_email text DEFAULT NULL)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE request account_deletion_requests; candidate jsonb; c admin_record_controls; exceptions jsonb;
BEGIN
 SELECT * INTO request FROM account_deletion_requests WHERE id=p_request AND claim_token=p_token AND status='purging' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 SELECT r.exceptions INTO exceptions FROM account_copy_reviews r WHERE request_id=p_request AND inventory_complete AND copy_actions_complete AND next_review_at>clock_timestamp();
 -- The caller's purge transaction locks these tables against concurrent new
 -- identifiable writes. This check is also available before external cleanup.
 FOR candidate IN SELECT * FROM admin_privacy_candidates_internal_v1(request.cleanup_user_id,p_subject_email) LOOP
  SELECT * INTO c FROM admin_record_controls WHERE record_kind=candidate->>'kind' AND record_key=candidate->>'key';
  IF NOT FOUND OR c.content_hash IS DISTINCT FROM candidate->>'hash' OR c.review_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'admin_records_review_required'; END IF;
  IF c.state NOT IN ('held','removed') AND c.erasure_clearances->request.cleanup_user_id::text->>'hash'=candidate->>'hash' THEN CONTINUE; END IF;
  -- Continued aggregate retention and narrow necessary evidence holds are
  -- exceptions, NOT an assertion that identifiable text was erased.
  IF ((c.state='held' AND c.hold_until>clock_timestamp() AND c.hold_review_at>clock_timestamp())
      OR (c.record_kind='audience' AND c.state='reviewed' AND c.expires_at>clock_timestamp()))
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(exceptions,'[]')) x
      WHERE x->>'kind'=c.record_kind AND x->>'key'=c.record_key AND x->>'hash'=c.content_hash
       AND x->>'assessmentReference'=c.assessment_reference AND length(btrim(x->>'reason'))>0)
  THEN CONTINUE; END IF;
  RAISE EXCEPTION 'admin_records_erasure_or_hold_required';
 END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.purge_account_database_v2(p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r account_deletion_requests; e jsonb; uid bigint; subs bigint[]; posts bigint[]; report jsonb:='[]'; f record; n integer; owned_refs text[];
BEGIN
 SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 uid:=r.cleanup_user_id;
 -- Prevent an identifiable record from appearing between the assessment and
 -- account removal. Bounded runner lock timeouts make a conflict retryable.
 LOCK TABLE user_case_notes,privilege_audit_log,platform_audience_daily IN SHARE ROW EXCLUSIVE MODE;
 PERFORM assert_admin_erasure_ready_v1(p_request_id,p_token,p_subject_email);
 IF NOT EXISTS(SELECT 1 FROM account_copy_reviews WHERE request_id=r.id AND inventory_complete AND copy_actions_complete AND next_review_at>clock_timestamp())
 THEN RAISE EXCEPTION 'copy_review_required'; END IF;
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
 RETURN report;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_privacy_candidates_internal_v1(bigint, text),
  public.admin_privacy_candidates_v1(uuid, uuid, bigint, text),
  public.apply_admin_record_review_v1(uuid, uuid, bigint, text, text, text, text, jsonb, jsonb, text),
  public.assert_admin_erasure_ready_v1(bigint, uuid, text),
  public.purge_account_database_v2(bigint, uuid, jsonb, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_privacy_candidates_v1(uuid, uuid, bigint, text),
  public.apply_admin_record_review_v1(uuid, uuid, bigint, text, text, text, text, jsonb, jsonb, text),
  public.assert_admin_erasure_ready_v1(bigint, uuid, text),
  public.purge_account_database_v2(bigint, uuid, jsonb, text)
  TO service_role;
