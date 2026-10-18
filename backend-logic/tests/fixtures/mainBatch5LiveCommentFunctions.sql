-- Live definitions captured read-only from production on 2026-10-18 (pg_get_functiondef), for tests/mainBatch5CommentReceipts.pgproof.mjs only.
CREATE OR REPLACE FUNCTION public.record_client_operation_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare row_value jsonb:=to_jsonb(new); uid bigint; begin
  if new.client_operation_id is not null then
    if new.client_request_hash is null or length(new.client_request_hash)<32 then raise exception 'operation fingerprint required'; end if;
    uid:=(row_value->>TG_ARGV[1])::bigint;
    -- media safety §3.7: the receipt and a cancel serialize on one lock; a
    -- tombstone written first refuses the insert.
    perform pg_advisory_xact_lock(hashtextextended('client-op:'||uid::text||':'||TG_ARGV[0]||':'||new.client_operation_id::text,0));
    if exists(select 1 from public.client_operation_tombstones t
      where t.user_id=uid and t.kind=TG_ARGV[0] and t.operation_id=new.client_operation_id) then
      raise exception using errcode='RMS10', message='operation_cancelled';
    end if;
    insert into public.client_operation_receipts(user_id,kind,operation_id,request_hash,result_id)
      values(uid,TG_ARGV[0],new.client_operation_id,new.client_request_hash,new.id);
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.mutate_owned_rora_comment_v1(p_comment_id bigint, p_post_id bigint, p_user_id bigint, p_operation text, p_text text DEFAULT NULL::text)
 RETURNS TABLE(outcome text, result jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  target public.rora_comments%ROWTYPE;
  next_text text;
BEGIN
  SELECT comment.* INTO target
  FROM public.rora_comments AS comment
  WHERE comment.id = p_comment_id
    AND comment.post_id = p_post_id
    AND comment.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found'::text, NULL::jsonb;
    RETURN;
  END IF;

  IF lower(trim(COALESCE(p_operation, ''))) = 'edit' THEN
    next_text := trim(COALESCE(p_text, ''));
    IF next_text = '' OR char_length(next_text) > 2000 THEN
      RETURN QUERY SELECT 'invalid_text'::text, to_jsonb(target);
      RETURN;
    END IF;
    UPDATE public.rora_comments AS comment
    SET text = next_text, edited_at = clock_timestamp()
    WHERE comment.id = target.id
    RETURNING comment.* INTO target;
    RETURN QUERY SELECT 'updated'::text, to_jsonb(target);
    RETURN;
  END IF;

  IF lower(trim(COALESCE(p_operation, ''))) = 'delete' THEN
    DELETE FROM public.rora_comments AS comment WHERE comment.id = target.id;
    IF target.parent_comment_id IS NULL THEN
      UPDATE public.rora_posts AS post
      SET comment_count = greatest(0, COALESCE(post.comment_count, 0) - 1)
      WHERE post.id = p_post_id;
    END IF;
    RETURN QUERY SELECT 'deleted'::text, to_jsonb(target);
    RETURN;
  END IF;

  RETURN QUERY SELECT 'invalid_operation'::text, NULL::jsonb;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.mutate_owned_profile_verse_comment_v1(p_comment_id bigint, p_verse_id bigint, p_user_id bigint, p_operation text, p_body text DEFAULT NULL::text)
 RETURNS TABLE(outcome text, result jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE target public.profile_verse_comments%ROWTYPE; next_body text;
BEGIN
  SELECT comment.* INTO target FROM public.profile_verse_comments AS comment
  WHERE comment.id=p_comment_id AND comment.verse_id=p_verse_id AND comment.user_id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text,NULL::jsonb; RETURN; END IF;
  IF lower(trim(COALESCE(p_operation,'')))='edit' THEN
    next_body := trim(COALESCE(p_body,''));
    IF next_body='' OR char_length(next_body)>2000 THEN
      RETURN QUERY SELECT 'invalid_body'::text,to_jsonb(target); RETURN;
    END IF;
    UPDATE public.profile_verse_comments AS comment SET body=next_body, edited_at=clock_timestamp()
    WHERE comment.id=target.id RETURNING comment.* INTO target;
    RETURN QUERY SELECT 'updated'::text,to_jsonb(target); RETURN;
  END IF;
  IF lower(trim(COALESCE(p_operation,'')))='delete' THEN
    DELETE FROM public.profile_verse_comments AS comment WHERE comment.id=target.id;
    RETURN QUERY SELECT 'deleted'::text,to_jsonb(target); RETURN;
  END IF;
  RETURN QUERY SELECT 'invalid_operation'::text,NULL::jsonb;
END;
$function$
;
