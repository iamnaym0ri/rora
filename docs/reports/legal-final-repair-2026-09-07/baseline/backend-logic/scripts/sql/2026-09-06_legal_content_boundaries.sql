-- Requires legal_account_lifecycle. Server-only visibility and write authority.
BEGIN;
CREATE OR REPLACE FUNCTION public.lifecycle_hidden_existing_subjects(p_type text,p_ids text[])
RETURNS TABLE(subject_id text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_type='post' THEN
  RETURN QUERY SELECT p.id::text FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE p.id::text=ANY(p_ids) AND (account_is_hidden(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='comment' THEN
  RETURN QUERY SELECT c.id::text FROM rora_comments c LEFT JOIN rora_posts p ON p.id=c.post_id LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE c.id::text=ANY(p_ids) AND (account_is_hidden(c.user_id) OR account_is_hidden(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='main_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM main_messages m WHERE m.id::text=ANY(p_ids) AND account_is_hidden(m.sender_id);
 ELSIF p_type='verse_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM dm_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
   WHERE m.id::text=ANY(p_ids) AND account_is_hidden(s.user_id);
 ELSIF p_type='verse_chat_message' THEN
  RETURN QUERY SELECT m.id::text FROM verse_chat_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=s.verse_id
   WHERE m.id::text=ANY(p_ids) AND (account_is_hidden(s.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='user_profile' THEN
  RETURN QUERY SELECT u.id::text FROM rora u WHERE u.id::text=ANY(p_ids) AND account_is_hidden(u.id);
 ELSIF p_type='verse_profile' THEN
  RETURN QUERY SELECT s.id::text FROM verse_sub_accounts s WHERE s.id::text=ANY(p_ids) AND account_is_hidden(s.user_id);
 ELSIF p_type='resource' THEN
  RETURN QUERY SELECT r.id::text FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
   WHERE r.id::text=ANY(p_ids) AND (account_is_hidden(r.created_by_user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='seed_asset' THEN
  RETURN; -- Independent licensed assets have a separate permission/AI gate.
 ELSE RAISE EXCEPTION 'unknown_lifecycle_subject';
 END IF;
END;
$$;

-- Cached packets referring to a purged/missing row must not remain visible.
CREATE OR REPLACE FUNCTION public.lifecycle_hidden_subjects(p_type text,p_ids text[])
RETURNS TABLE(subject_id text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE target_table text; existing_ids text[];
BEGIN
 IF p_type='seed_asset' THEN RETURN; END IF;
 target_table:=CASE p_type WHEN 'post' THEN 'rora_posts' WHEN 'comment' THEN 'rora_comments'
 WHEN 'main_dm_message' THEN 'main_messages' WHEN 'verse_dm_message' THEN 'dm_messages'
 WHEN 'verse_chat_message' THEN 'verse_chat_messages' WHEN 'user_profile' THEN 'rora'
 WHEN 'verse_profile' THEN 'verse_sub_accounts' WHEN 'resource' THEN 'verse_resources' END;
 IF target_table IS NULL THEN RAISE EXCEPTION 'unknown_lifecycle_subject'; END IF;
 EXECUTE format('SELECT coalesce(array_agg(id::text),ARRAY[]::text[]) FROM public.%I WHERE id::text=ANY($1)',target_table)
 INTO existing_ids USING p_ids;
 RETURN QUERY SELECT unnest(p_ids) EXCEPT SELECT unnest(existing_ids);
 RETURN QUERY SELECT h.subject_id FROM lifecycle_hidden_existing_subjects(p_type,p_ids) h;
END;
$$;
REVOKE ALL ON FUNCTION public.lifecycle_hidden_existing_subjects(text,text[]) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.guard_account_content_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint; row_json jsonb:=to_jsonb(NEW);
BEGIN
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ARRAY['post_id','parent_comment_id','reply_to_message_id'])=(to_jsonb(OLD)-ARRAY['post_id','parent_comment_id','reply_to_message_id'])
 AND (row_json->>'post_id') IS NULL AND (row_json->>'parent_comment_id') IS NULL AND (row_json->>'reply_to_message_id') IS NULL THEN
  RETURN NEW; -- Content-free structural detachment during another user's purge.
 END IF;
 IF TG_ARGV[0]='persona' THEN
  SELECT user_id INTO uid FROM verse_sub_accounts WHERE id=(row_json->>TG_ARGV[1])::bigint;
 ELSE uid:=(row_json->>TG_ARGV[1])::bigint;
 END IF;
 -- Serialize with the deletion request transaction; checking without the lock
 -- admits a writer that began just before acceptance.
 PERFORM 1 FROM rora WHERE id=uid FOR KEY SHARE;
 IF account_is_hidden(uid) THEN RAISE EXCEPTION 'account_pending_deletion'; END IF;
 RETURN NEW;
END;
$$;
DO $$
DECLARE spec text[];
BEGIN
 FOREACH spec SLICE 1 IN ARRAY ARRAY[
 ['rora_posts','user','user_id'],['rora_comments','user','user_id'],
 ['main_messages','user','sender_id'],['dm_messages','persona','sender_subaccount_id'],
 ['verse_chat_messages','persona','sender_subaccount_id'],['verse_resources','user','created_by_user_id'],
 ['verse_sub_accounts','user','user_id'],['verse_feed_events','persona','subaccount_id'],
 ['verse_feed_user_profiles','persona','subaccount_id'],['verse_user_taste_profiles','user','user_id'],
 ['verse_hub_events','user','user_id'],['verse_search_history','persona','sub_acc_id']]
 LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS guard_account_content_write ON public.%I',spec[1]);
  EXECUTE format('CREATE TRIGGER guard_account_content_write BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_account_content_write(%L,%L)',spec[1],spec[2],spec[3]);
 END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.lifecycle_hidden_subjects(text,text[]),public.guard_account_content_write() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lifecycle_hidden_subjects(text,text[]) TO service_role;
COMMIT;
