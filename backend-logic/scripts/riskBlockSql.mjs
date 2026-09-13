export const blockSql = `
CREATE FUNCTION public.contact_allowed_v1(a bigint,b bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT a IS NOT NULL AND b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.user_blocks
 WHERE kind='block' AND ((user_id=a AND blocked_user_id=b) OR (user_id=b AND blocked_user_id=a)))
$$;
CREATE FUNCTION public.contact_content_actor_v1(k text,i text) RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE actor bigint;
BEGIN
 CASE k
 WHEN 'post' THEN SELECT user_id INTO actor FROM public.rora_posts WHERE id::text=i;
 WHEN 'comment' THEN SELECT user_id INTO actor FROM public.rora_comments WHERE id::text=i;
 WHEN 'main_dm_message' THEN SELECT sender_id INTO actor FROM public.main_messages WHERE id::text=i;
 WHEN 'verse_dm_message' THEN SELECT s.user_id INTO actor FROM public.dm_messages m JOIN public.verse_sub_accounts s ON s.id=m.sender_subaccount_id WHERE m.id::text=i;
 WHEN 'verse_chat_message' THEN SELECT s.user_id INTO actor FROM public.verse_chat_messages m JOIN public.verse_sub_accounts s ON s.id=m.sender_subaccount_id WHERE m.id::text=i;
 ELSE RAISE EXCEPTION 'unsupported_contact_content'; END CASE;
 RETURN actor;
END $$;
CREATE FUNCTION public.allowed_contact_content_v1(p_viewer bigint,p_kind text,p_ids text[]) RETURNS SETOF text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE i text; related text; allowed boolean;
BEGIN
 IF cardinality(p_ids)>500 THEN RAISE EXCEPTION 'contact_batch_too_large'; END IF;
 FOREACH i IN ARRAY p_ids LOOP
  allowed:=public.contact_allowed_v1(p_viewer,public.contact_content_actor_v1(p_kind,i));
  IF allowed AND p_kind='main_dm_message' THEN
   SELECT meta #>> '{forwardedFrom,messageId}' INTO related FROM public.main_messages WHERE id::text=i;
   IF related IS NOT NULL THEN allowed:=public.contact_allowed_v1(p_viewer,public.contact_content_actor_v1('main_dm_message',related)); END IF;
  END IF;
  IF allowed THEN RETURN NEXT i; END IF;
 END LOOP;
END $$;
CREATE FUNCTION public.guard_blocked_contact_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE actor bigint; target bigint; n integer; t text;
BEGIN
 IF TG_TABLE_NAME='rora_comments' THEN
  actor:=NEW.user_id; SELECT user_id INTO target FROM public.rora_posts WHERE id=NEW.post_id;
  IF NOT public.contact_allowed_v1(actor,target) THEN RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501'; END IF;
  IF NEW.parent_comment_id IS NOT NULL THEN
   SELECT user_id INTO target FROM public.rora_comments WHERE id=NEW.parent_comment_id;
   IF NOT public.contact_allowed_v1(actor,target) THEN RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501'; END IF;
  END IF;
 ELSIF TG_TABLE_NAME='dm_messages' THEN
  SELECT user_id INTO actor FROM public.verse_sub_accounts WHERE id=NEW.sender_subaccount_id;
  SELECT count(*) INTO n FROM public.dm_members WHERE thread_id=NEW.thread_id;
  IF n<=2 AND EXISTS(SELECT 1 FROM public.dm_members m JOIN public.verse_sub_accounts s ON s.id=m.subaccount_id
    WHERE m.thread_id=NEW.thread_id AND NOT public.contact_allowed_v1(actor,s.user_id)) THEN RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501'; END IF;
  IF NEW.reply_to_message_id IS NOT NULL AND NOT public.contact_allowed_v1(actor,public.contact_content_actor_v1('verse_dm_message',NEW.reply_to_message_id::text)) THEN RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501'; END IF;
 ELSIF TG_TABLE_NAME='verse_chat_messages' THEN
  SELECT user_id INTO actor FROM public.verse_sub_accounts WHERE id=NEW.sender_subaccount_id;
  IF NEW.reply_to_message_id IS NOT NULL AND NOT public.contact_allowed_v1(actor,public.contact_content_actor_v1('verse_chat_message',NEW.reply_to_message_id::text)) THEN RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501'; END IF;
 ELSIF TG_TABLE_NAME='inbox_events' THEN
  IF NEW.actor_id IS NOT NULL AND NOT public.contact_allowed_v1(NEW.actor_id,NEW.user_id) THEN RETURN NULL; END IF;
 ELSIF TG_TABLE_NAME='verse_activity_events' THEN
  SELECT user_id INTO actor FROM public.verse_sub_accounts WHERE id=NEW.actor_sub_acc_id;
  SELECT user_id INTO target FROM public.verse_sub_accounts WHERE id=NEW.recipient_sub_acc_id;
  IF actor IS NOT NULL AND NOT public.contact_allowed_v1(actor,target) THEN RETURN NULL; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE ON public.rora_comments FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_contact_v1();
CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_contact_v1();
CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE ON public.verse_chat_messages FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_contact_v1();
CREATE TRIGGER risk_block_contact BEFORE INSERT ON public.inbox_events FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_contact_v1();
CREATE TRIGGER risk_block_contact BEFORE INSERT ON public.verse_activity_events FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_contact_v1();
REVOKE ALL ON FUNCTION public.contact_allowed_v1(bigint,bigint),public.contact_content_actor_v1(text,text),public.allowed_contact_content_v1(bigint,text,text[]),public.guard_blocked_contact_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.allowed_contact_content_v1(bigint,text,text[]) TO service_role;
`;
