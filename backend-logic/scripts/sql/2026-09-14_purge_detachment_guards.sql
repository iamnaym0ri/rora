-- CONTENT-FREE DETACHMENT PASSES THE CONTACT AND DELETION-WINDOW GUARDS
--
-- The account purge keeps other people's contributions but removes their link
-- to the departing person's content: it sets `rora_comments.post_id` and
-- `parent_comment_id`, and `dm_messages`/`verse_chat_messages`
-- `.reply_to_message_id`, to NULL. Two row guards treated that as a write:
--
--   guard_blocked_contact_v1 (risk_block_contact, 2026-09-12) evaluates the
--   NEW row. Clearing `post_id` makes the post's author NULL, and
--   contact_allowed_v1 refuses a NULL party, so purging any account whose post
--   has someone else's comment raised `blocked_contact`; in a blocked
--   two-person DM thread, detaching the other person's reply raised it too.
--   The purge rolled back and retried forever.
--
--   guard_account_content_write exempted detachment only when all three link
--   columns end up NULL, so detaching a reply that still sits on a third
--   person's post, written by someone who is also in their deletion window,
--   raised `account_pending_deletion` until that second account was purged.
--
-- Removing a link cannot create contact or content. One rule for both guards:
-- an UPDATE that changes nothing except those three columns, and changes each
-- of them only to NULL. Everything else — any new link, any other column, any
-- INSERT — is evaluated exactly as before.

CREATE OR REPLACE FUNCTION public.content_free_detachment_v1(p_old jsonb, p_new jsonb)
RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path TO 'pg_catalog'
AS $$
  SELECT p_old IS NOT NULL AND p_new IS NOT NULL
     AND p_new IS DISTINCT FROM p_old
     AND (p_new - ARRAY['post_id','parent_comment_id','reply_to_message_id'])
         = (p_old - ARRAY['post_id','parent_comment_id','reply_to_message_id'])
     AND NOT EXISTS (
       SELECT 1 FROM unnest(ARRAY['post_id','parent_comment_id','reply_to_message_id']) AS k(name)
        WHERE (p_new -> k.name) IS DISTINCT FROM (p_old -> k.name)
          AND (p_new ->> k.name) IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.content_free_detachment_v1(jsonb, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_blocked_contact_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE actor bigint; target bigint; n integer; t text;
BEGIN
 IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) THEN
  RETURN NEW; -- Sealing or retiring an existing body creates no contact.
 END IF;
 IF TG_OP='UPDATE' AND public.content_free_detachment_v1(to_jsonb(OLD),to_jsonb(NEW)) THEN
  RETURN NEW; -- Removing a link to someone's content creates no contact.
 END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.guard_account_content_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid bigint; row_json jsonb:=to_jsonb(NEW);
BEGIN
 IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),row_json) THEN
  RETURN NEW; -- Sealing or retiring the readable copy of existing content is not a content write.
 END IF;
 IF TG_OP='UPDATE' AND public.content_free_detachment_v1(to_jsonb(OLD),row_json) THEN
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
$function$;

REVOKE ALL ON FUNCTION public.guard_blocked_contact_v1(), public.guard_account_content_write() FROM PUBLIC, anon, authenticated;
