-- Matching media runtime required. Runs after the original twelve transitions.
BEGIN;
CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT * FROM authorize_owned_media_v3(p_id,p_viewer)
$$;

-- Enumerate candidates through indexed object keys/IDs/legacy URLs, then run
-- the existing strict reference matcher. Captions and arbitrary URLs grant no
-- authority. Explicit storage pairs also cover Resource/ChannelHub objects.
CREATE FUNCTION public.media_reference_keys_v1(p_value jsonb)
RETURNS TABLE(bucket text,object_key text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 WITH nodes AS (SELECT DISTINCT value FROM jsonb_path_query(coalesce(p_value,'null'), '$.**') n(value)),
 tokens AS (SELECT DISTINCT value#>>'{}' token FROM nodes WHERE jsonb_typeof(value)='string'),
 candidates AS (
  SELECT o.* FROM tokens t JOIN owned_media_objects o ON o.object_key=t.token
  UNION SELECT o.* FROM tokens t JOIN owned_media_objects o ON o.legacy_urls @> ARRAY[split_part(t.token,'?',1)]
  UNION SELECT o.* FROM tokens t JOIN owned_media_objects o ON o.id=CASE WHEN split_part(t.token,'?',1) ~ '/media/owned/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
   THEN right(split_part(t.token,'?',1),36)::uuid END
 )
 SELECT o.bucket,o.object_key FROM candidates o WHERE media_value_references_v1(p_value,o::owned_media_objects)
 UNION
 SELECT coalesce(value->>'storageBucket',value->>'storage_bucket',value->>'bucket','rora-media'),
  coalesce(value->>'storageObjectKey',value->>'storage_object_key',value->>'storagePath',value->>'objectKey')
 FROM nodes WHERE jsonb_typeof(value)='object'
  AND coalesce(value->>'storageObjectKey',value->>'storage_object_key',value->>'storagePath',value->>'objectKey','')<>''
$$;

CREATE FUNCTION public.media_reference_row_v1(p_table text,r jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE payload jsonb; uid bigint; sid text; active boolean:=true; owner_subaccount bigint;
BEGIN
 sid:=CASE p_table WHEN 'user_profiles' THEN r->>'user_id' WHEN 'verses' THEN r->>'verse_id' ELSE r->>'id' END;
 uid:=coalesce(r->>'user_id',r->>'owner_user_id',r->>'created_by_user_id',r->>'actor_user_id',CASE WHEN p_table='main_messages' THEN r->>'sender_id' END)::bigint;
 owner_subaccount:=coalesce(r->>'sender_subaccount_id',r->>'subaccount_id')::bigint;
 IF uid IS NULL AND owner_subaccount IS NOT NULL THEN SELECT user_id INTO uid FROM verse_sub_accounts WHERE id=owner_subaccount; END IF;
 CASE p_table
 WHEN 'rora_posts' THEN payload:=jsonb_build_array(r->'media',r#>'{metadata,media}',r#>'{metadata,attachments}',r#>'{metadata,storageObjects}');
 WHEN 'user_profiles' THEN payload:=jsonb_build_array(r->'profile_picture',r->'banner_picture',r->'background_image');
 WHEN 'verse_sub_accounts' THEN payload:=jsonb_build_array(r->'profiledata',r->'acc_settings');
 WHEN 'main_messages' THEN payload:=jsonb_build_array(r->'attachments',r#>'{meta,attachments}');
 WHEN 'dm_messages','verse_chat_messages' THEN payload:=jsonb_build_array(r->'attachments',r->'media_url',jsonb_build_object('storageBucket',r->'media_storage_bucket','storageObjectKey',r->'media_storage_object_key'));
 WHEN 'verse_boards' THEN payload:=jsonb_build_array(r->'cover_image_url',r->'cover_media_url',jsonb_build_object('storageObjectKey',r->'cover_image_object_key'));
 WHEN 'verses' THEN payload:=jsonb_build_array(r->'builder_config',r->'compiled_payload');
 WHEN 'verse_resources' THEN
  payload:=jsonb_build_object('storageBucket',r->'storage_bucket','storageObjectKey',r->'storage_object_key');
  active:=r->>'deleted_at' IS NULL AND coalesce(r->>'status','')<>'deleted';
 WHEN 'channel_hub_attachment_stages' THEN
  payload:=jsonb_build_object('storageBucket',r->'storage_bucket','storageObjectKey',r->'storage_object_key');
  active:=coalesce(r->>'status','') NOT IN ('cleanup_pending','cleaned','failed');
 WHEN 'channel_hub_message_attachments' THEN
  SELECT jsonb_build_object('storageBucket',s.storage_bucket,'storageObjectKey',s.storage_object_key),s.actor_user_id INTO payload,uid
   FROM channel_hub_attachment_stages s WHERE s.id=(r->>'stage_id')::uuid;
 ELSE RAISE EXCEPTION 'unsupported_media_reference_source';
 END CASE;
 RETURN jsonb_build_object('id',sid,'owner',uid,'scope',r->>'thread_id','active',active,'media',payload);
END $$;

CREATE FUNCTION public.touch_media_fence_v1(p_bucket text,p_key text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result text;
BEGIN
 INSERT INTO media_storage_fences(bucket,object_key) VALUES(p_bucket,p_key)
 ON CONFLICT(bucket,object_key) DO UPDATE SET epoch=media_storage_fences.epoch+1,updated_at=clock_timestamp()
 RETURNING state INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.guard_media_reference_values_v1(p_table text,p_old jsonb,p_new jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old_row jsonb; new_row jsonb; pair record; fence text;
BEGIN
 old_row:=CASE WHEN p_old IS NOT NULL THEN media_reference_row_v1(p_table,p_old) END;
 new_row:=CASE WHEN p_new IS NOT NULL THEN media_reference_row_v1(p_table,p_new) END;
 IF old_row IS NOT DISTINCT FROM new_row THEN RETURN; END IF;
 -- The same fence row is updated by every writer and every deletion claim.
 -- Ordered locks avoid inverse object ordering; an older RR transaction gets
 -- a serialization error rather than missing a newly committed deletion.
 FOR pair IN SELECT * FROM media_reference_keys_v1(old_row->'media') UNION SELECT * FROM media_reference_keys_v1(new_row->'media') ORDER BY bucket,object_key LOOP
  fence:=touch_media_fence_v1(pair.bucket,pair.object_key);
  IF fence<>'live' AND coalesce((new_row->>'active')::boolean,false)
   AND EXISTS(SELECT 1 FROM media_reference_keys_v1(new_row->'media') n WHERE n.bucket=pair.bucket AND n.object_key=pair.object_key)
   AND NOT (coalesce((old_row->>'active')::boolean,false) AND old_row->'media'=new_row->'media')
  THEN RAISE EXCEPTION 'media_is_being_removed'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION public.sync_media_reference_v1(p_table text,p_old jsonb,p_new jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE old_row jsonb; new_row jsonb;
BEGIN
 old_row:=CASE WHEN p_old IS NOT NULL THEN media_reference_row_v1(p_table,p_old) END;
 new_row:=CASE WHEN p_new IS NOT NULL THEN media_reference_row_v1(p_table,p_new) END;
 IF old_row IS NOT DISTINCT FROM new_row THEN RETURN; END IF;
 PERFORM guard_media_reference_values_v1(p_table,p_old,p_new);
 DELETE FROM media_storage_references WHERE source_table=p_table AND source_id=coalesce(new_row->>'id',old_row->>'id');
 IF p_new IS NOT NULL THEN
  INSERT INTO media_storage_references(bucket,object_key,source_table,source_id,owner_user_id,scope_id,active)
  SELECT k.bucket,k.object_key,p_table,new_row->>'id',(new_row->>'owner')::bigint,new_row->>'scope',(new_row->>'active')::boolean
  FROM media_reference_keys_v1(new_row->'media') k;
 END IF;
 -- Preserve old pointers, including known derivative entries, before a row
 -- disappears. Any legitimate other reference will retain the shared object.
 INSERT INTO media_object_cleanup(object_id,bucket,object_key,reason)
 SELECT o.id,o.bucket,o.object_key,'reference_removed' FROM media_reference_keys_v1(old_row->'media') k
 JOIN owned_media_objects o ON o.bucket=k.bucket AND o.object_key=k.object_key
 WHERE o.audience<>'independent' AND o.deleted_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM media_reference_keys_v1(new_row->'media') n WHERE n.bucket=k.bucket AND n.object_key=k.object_key AND (new_row->>'active')::boolean)
 ON CONFLICT(object_id) DO UPDATE SET requested_at=clock_timestamp(),completed_at=NULL,disposition=NULL,purge_generation=NULL,
  next_attempt_at=clock_timestamp(),reason=excluded.reason,last_error_code=NULL
 WHERE media_object_cleanup.claimed_until IS NULL OR media_object_cleanup.claimed_until<clock_timestamp();
END $$;
CREATE FUNCTION public.media_reference_guard_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM guard_media_reference_values_v1(TG_TABLE_NAME,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END);
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE FUNCTION public.media_reference_write_v1() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM sync_media_reference_v1(TG_TABLE_NAME,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END);
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;

CREATE FUNCTION public.begin_media_storage_removal_v1(p_bucket text,p_key text,p_kind text DEFAULT NULL,p_id text DEFAULT NULL,p_token uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint;
BEGIN
 IF p_bucket IS NULL OR p_key IS NULL OR p_key='' THEN RAISE EXCEPTION 'invalid_media_object'; END IF;
 IF p_kind='account' THEN
  SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE id=p_id::bigint AND claim_token=p_token AND status='purging' AND purge_after<=clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 ELSIF p_kind='main_thread' THEN
  IF EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=p_id::bigint AND closed_at IS NULL)
   OR NOT EXISTS(SELECT 1 FROM media_removal_steps WHERE kind='main_thread' AND entity_id=p_id AND completed_at IS NULL)
  THEN RAISE EXCEPTION 'thread_still_available'; END IF;
 ELSIF p_kind IS NOT NULL THEN RAISE EXCEPTION 'unsupported_media_removal_context';
 END IF;
 PERFORM touch_media_fence_v1(p_bucket,p_key);
 IF EXISTS(SELECT 1 FROM media_storage_references r WHERE r.bucket=p_bucket AND r.object_key=p_key AND r.active
  AND NOT(coalesce(p_kind='account' AND r.owner_user_id=uid,false) OR coalesce(p_kind='main_thread' AND r.source_table='main_messages' AND r.scope_id=p_id,false)))
 THEN RETURN 'retained_current_reference'; END IF;
 UPDATE media_storage_fences SET state='removing',started_at=coalesce(started_at,clock_timestamp()),updated_at=clock_timestamp()
  WHERE bucket=p_bucket AND object_key=p_key AND state<>'removed';
 UPDATE owned_media_objects SET deleted_at=coalesce(deleted_at,clock_timestamp()) WHERE bucket=p_bucket AND object_key=p_key;
 RETURN 'removing';
END $$;
CREATE FUNCTION public.finish_media_storage_removal_v1(p_bucket text,p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=p_bucket AND name=p_key) THEN RAISE EXCEPTION 'media_storage_bytes_remain'; END IF;
 UPDATE media_storage_fences SET state='removed',updated_at=clock_timestamp() WHERE bucket=p_bucket AND object_key=p_key AND state='removing';
END $$;
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT authorize_public_resource_media_v2(p_bucket,p_key) AND NOT EXISTS(SELECT 1 FROM media_storage_fences WHERE bucket=p_bucket AND object_key=p_key AND state<>'live')
$$;

CREATE FUNCTION public.claim_media_object_cleanup_v1() RETURNS SETOF media_object_cleanup
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE task media_object_cleanup;
BEGIN
 SELECT * INTO task FROM media_object_cleanup WHERE completed_at IS NULL AND next_attempt_at<=clock_timestamp()
 AND (claimed_until IS NULL OR claimed_until<clock_timestamp()) ORDER BY next_attempt_at,requested_at LIMIT 1;
 IF NOT FOUND THEN RETURN; END IF;
 -- Lock fence before queue, matching writer order. Recheck the selected task
 -- after waiting so stale/duplicate claimers cannot proceed.
 PERFORM touch_media_fence_v1(task.bucket,task.object_key);
 SELECT * INTO task FROM media_object_cleanup WHERE object_id=task.object_id AND completed_at IS NULL
 AND next_attempt_at<=clock_timestamp() AND (claimed_until IS NULL OR claimed_until<clock_timestamp()) FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF begin_media_storage_removal_v1(task.bucket,task.object_key)='retained_current_reference' THEN
  UPDATE media_object_cleanup SET completed_at=clock_timestamp(),disposition='retained_current_reference',last_error_code=NULL WHERE object_id=task.object_id;
  RETURN;
 END IF;
 UPDATE media_object_cleanup SET claim_token=gen_random_uuid(),claimed_until=clock_timestamp()+interval '2 minutes',
  attempts=attempts+1 WHERE object_id=task.object_id RETURNING * INTO task;
 RETURN NEXT task;
END $$;
CREATE FUNCTION public.media_object_cleanup_checkpoint_v1(p_id uuid,p_token uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE task media_object_cleanup; g bigint;
BEGIN
 SELECT * INTO task FROM media_object_cleanup WHERE object_id=p_id AND claim_token=p_token AND claimed_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'media_claim_expired'; END IF;
 IF task.purge_generation IS NULL THEN
  g:=enqueue_media_invalidation_v1();
  UPDATE media_object_cleanup SET purge_generation=g WHERE object_id=p_id;
  RETURN false;
 END IF;
 RETURN EXISTS(SELECT 1 FROM media_cache_invalidation WHERE processed_generation>=task.purge_generation);
END $$;
CREATE FUNCTION public.finish_media_object_cleanup_v1(p_id uuid,p_token uuid,p_error text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM media_object_cleanup WHERE object_id=p_id AND claim_token=p_token AND claimed_until>clock_timestamp())
 THEN RAISE EXCEPTION 'media_claim_expired'; END IF;
 IF p_error IS NULL AND NOT media_object_cleanup_checkpoint_v1(p_id,p_token) THEN RAISE EXCEPTION 'media_purge_pending'; END IF;
 UPDATE media_object_cleanup SET claim_token=NULL,claimed_until=NULL,
  completed_at=CASE WHEN p_error IS NULL THEN clock_timestamp() ELSE NULL END,
  disposition=CASE WHEN p_error IS NULL THEN 'removed' ELSE NULL END,
  last_error_code=CASE WHEN p_error IS NULL THEN NULL WHEN p_error='media_purge_pending' THEN p_error ELSE 'storage_removal_failed' END,
  next_attempt_at=clock_timestamp()+interval '1 minute' WHERE object_id=p_id;
END $$;


-- Index only media-bearing metadata, in batches of at most 100 per source.
DO $index$ DECLARE spec record; item record; last_key text; key_type text; select_fields text; query text; n integer;
BEGIN
 FOR spec IN SELECT key name,value FROM jsonb_each($spec${"rora_posts": {"key": "id", "fields": ["id", "user_id", "media", "metadata"]}, "user_profiles": {"key": "user_id", "fields": ["user_id", "profile_picture", "banner_picture", "background_image"]}, "verse_sub_accounts": {"key": "id", "fields": ["id", "user_id", "profiledata", "acc_settings"]}, "main_messages": {"key": "id", "fields": ["id", "sender_id", "thread_id", "attachments", "meta"]}, "dm_messages": {"key": "id", "fields": ["id", "sender_subaccount_id", "thread_id", "attachments", "media_url", "media_storage_bucket", "media_storage_object_key"]}, "verse_chat_messages": {"key": "id", "fields": ["id", "sender_subaccount_id", "media_url", "media_storage_bucket", "media_storage_object_key"]}, "verse_boards": {"key": "id", "fields": ["id", "subaccount_id", "cover_image_url", "cover_media_url", "cover_image_object_key"]}, "verses": {"key": "verse_id", "fields": ["verse_id", "owner_user_id", "builder_config", "compiled_payload"]}, "verse_resources": {"key": "id", "fields": ["id", "created_by_user_id", "storage_bucket", "storage_object_key", "deleted_at", "status"]}, "channel_hub_attachment_stages": {"key": "id", "fields": ["id", "actor_user_id", "storage_bucket", "storage_object_key", "status"]}, "channel_hub_message_attachments": {"key": "id", "fields": ["id", "stage_id"]}}$spec$::jsonb) ORDER BY key LOOP
  EXECUTE format('LOCK TABLE public.%I IN SHARE ROW EXCLUSIVE MODE',spec.name);
  SELECT format_type(a.atttypid,a.atttypmod) INTO key_type FROM pg_attribute a WHERE a.attrelid=('public.'||spec.name)::regclass AND a.attname=spec.value->>'key';
  SELECT string_agg(format('%L,%I',f,f),',') INTO select_fields FROM jsonb_array_elements_text(spec.value->'fields') fields(f);
  last_key:=NULL;
  LOOP
   query:=format('SELECT jsonb_build_object(%s) row FROM public.%I %s ORDER BY %I LIMIT 100',select_fields,spec.name,
    CASE WHEN last_key IS NULL THEN '' ELSE format('WHERE %I > %L::%s',spec.value->>'key',last_key,key_type) END,spec.value->>'key');
   n:=0;
   FOR item IN EXECUTE query LOOP
    PERFORM sync_media_reference_v1(spec.name,NULL,item.row);last_key:=item.row->>(spec.value->>'key');n:=n+1;
   END LOOP;
   EXIT WHEN n<100;
  END LOOP;
  EXECUTE format('CREATE TRIGGER media_reference_fence BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION media_reference_guard_v1()',spec.name);
  EXECUTE format('CREATE TRIGGER media_reference_index AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION media_reference_write_v1()',spec.name);
 END LOOP;
END $index$;

CREATE FUNCTION public.guard_owned_media_fence_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.deleted_at IS NULL AND touch_media_fence_v1(NEW.bucket,NEW.object_key)<>'live' THEN RAISE EXCEPTION 'media_is_being_removed'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER owned_media_reference_fence BEFORE INSERT OR UPDATE OF bucket,object_key,deleted_at ON owned_media_objects FOR EACH ROW EXECUTE FUNCTION guard_owned_media_fence_v1();
REVOKE ALL ON FUNCTION guard_owned_media_fence_v1() FROM PUBLIC,anon,authenticated;

-- Counters must not flush every image cache. Only meaningful authority/data
-- changes invalidate; INSERT can revoke only in these restriction domains.
CREATE FUNCTION public.media_authority_change_v2() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ignore_fields text[]:=ARRAY['updated_at','last_active_at','last_accessed_at','like_count','comment_count','share_count','view_count','save_count'];
BEGIN
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ignore_fields) IS NOT DISTINCT FROM (to_jsonb(OLD)-ignore_fields) THEN RETURN NULL; END IF;
 IF TG_OP='INSERT' AND TG_TABLE_NAME NOT IN ('moderation_subject_state','account_deactivation_requests','account_deletion_requests',
  'account_erasure_ledger','media_erasure_ledger','user_profiles','rora_main_settings','verse_user_settings','media_delivery_reviews') THEN RETURN NULL; END IF;
 PERFORM enqueue_media_invalidation_v1();RETURN NULL;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['owned_media_objects','media_delivery_reviews','media_trusted_origins','media_legacy_context_aliases','user_profiles','rora_main_settings',
 'rora_posts','verse_user_settings','verse_sub_accounts','verses','verse_memberships','user_blocks','friends',
 'account_deactivation_requests','account_deletion_requests','account_erasure_ledger','media_erasure_ledger','moderation_subject_state',
 'main_messages','main_message_participants','dm_messages','dm_members','verse_chat_messages',
 'verse_chat_memberships','verse_chat_rooms','verse_chat_room_members','verse_chat_channels','verse_boards','verse_resources','verse_resource_links'] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS media_cache_invalidation ON public.%I',t);
  EXECUTE format('CREATE TRIGGER media_cache_invalidation AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION media_authority_change_v2()',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.prune_completed_media_removal_v1() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE steps bigint; objects bigint;
BEGIN
 DELETE FROM media_removal_steps WHERE completed_at<clock_timestamp()-interval '30 days';GET DIAGNOSTICS steps=ROW_COUNT;
 DELETE FROM media_object_cleanup WHERE completed_at<clock_timestamp()-interval '30 days';GET DIAGNOSTICS objects=ROW_COUNT;
 RETURN steps+objects;
END $$;
REVOKE ALL ON FUNCTION guard_media_reference_values_v1(text,jsonb,jsonb),media_reference_guard_v1(),media_reference_keys_v1(jsonb),media_reference_row_v1(text,jsonb),touch_media_fence_v1(text,text),sync_media_reference_v1(text,jsonb,jsonb),media_reference_write_v1(),begin_media_storage_removal_v1(text,text,text,text,uuid),finish_media_storage_removal_v1(text,text),claim_media_object_cleanup_v1(),media_object_cleanup_checkpoint_v1(uuid,uuid),finish_media_object_cleanup_v1(uuid,uuid,text),media_authority_change_v2() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION begin_media_storage_removal_v1(text,text,text,text,uuid),finish_media_storage_removal_v1(text,text),claim_media_object_cleanup_v1(),media_object_cleanup_checkpoint_v1(uuid,uuid),finish_media_object_cleanup_v1(uuid,uuid,text) TO service_role;
-- Presence is the atomic completion marker for this transaction, including all
-- writer guards and the reference-index bootstrap. Preparation never adds it.
CREATE FUNCTION public.media_cache_runtime_ready_v1() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT true $$;
REVOKE ALL ON FUNCTION public.media_cache_runtime_ready_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_cache_runtime_ready_v1() TO service_role;
COMMIT;
