-- MAIN DIRECT MESSAGES: THE BLOCK IS ENFORCED WHERE THE ROW IS WRITTEN
--
-- Verse direct messages refuse a write in a two-person thread with a block in
-- the database (guard_blocked_contact_v1). Main direct messages checked the
-- block only in the service, before the insert, and not at all on edit:
--   * a block committed between the service's check and the insert still let
--     that message through, and the delivery then reopened the blocker's seat;
--   * a blocked sender could still change the text of an earlier message that
--     the blocker reads in the history.
--
-- This trigger applies the same rule to main_messages: in a thread with at most
-- two seats (closed seats count), an INSERT or a change of the message text by
-- a sender who is blocked by, or has blocked, the other participant raises
-- `blocked_contact` (42501). Groups keep their current rule (blocks do not stop
-- posting to a group). Not a contact, and therefore not refused: sealing or
-- retiring the readable copy (representation-only), and updates that leave the
-- text unchanged — reply-reference scrubs, thread-time maintenance, deletion.

CREATE OR REPLACE FUNCTION public.guard_blocked_main_message_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE seats integer;
BEGIN
 IF TG_OP='UPDATE' AND (public.protected_representation_only_v1('main_messages',to_jsonb(OLD),to_jsonb(NEW))
    OR (NEW.body IS NOT DISTINCT FROM OLD.body AND NEW.body_enc IS NOT DISTINCT FROM OLD.body_enc)) THEN
  RETURN NEW; -- Only new text is a new contact.
 END IF;
 SELECT count(*) INTO seats FROM public.main_message_participants WHERE thread_id=NEW.thread_id;
 IF seats<=2 AND EXISTS(SELECT 1 FROM public.main_message_participants p
    WHERE p.thread_id=NEW.thread_id AND p.user_id<>NEW.sender_id AND NOT public.contact_allowed_v1(NEW.sender_id,p.user_id)) THEN
  RAISE EXCEPTION 'blocked_contact' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.guard_blocked_main_message_v1() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS risk_block_contact ON public.main_messages;
CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE OF body, body_enc ON public.main_messages
 FOR EACH ROW EXECUTE FUNCTION public.guard_blocked_main_message_v1();
