-- Live definitions captured read-only from production on 2026-10-21 (pg_get_functiondef), for tests/verseB6Sr6Boundaries.pgproof.mjs only.
-- record_client_operation_v1() md5 c71d5b2d46dbbc2e06eb5dffd24abbce; create_verse_post(...) md5 9cbade6fb705ece473441bb6d109753a.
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

CREATE OR REPLACE FUNCTION public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text DEFAULT NULL::text, p_layout_family text DEFAULT NULL::text, p_focus_mode text DEFAULT NULL::text, p_composition_mode text DEFAULT NULL::text, p_video_duration_class text DEFAULT NULL::text)
 RETURNS rora_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_row public.rora_posts;
BEGIN
  INSERT INTO public.rora_posts (
    user_id,
    verse_subaccount_id,
    scope,
    verse_type,
    verse_id,
    post_type,
    text_content,
    media,
    hashtags,
    visibility,
    metadata,
    updated_at,
    content_family,
    layout_family,
    focus_mode,
    composition_mode,
    video_duration_class
  ) VALUES (
    p_user_id,
    p_verse_subaccount_id,
    'verse',
    COALESCE(NULLIF(p_verse_type, ''), 'aesthetics'),
    COALESCE(NULLIF(p_verse_id,   ''), 'aesthetics'),
    'post',
    NULLIF(p_caption, ''),
    COALESCE(p_media,    '[]'::jsonb),
    COALESCE(p_hashtags, '{}'::text[]),
    COALESCE(NULLIF(p_visibility, ''), 'public'),
    COALESCE(p_metadata, '{}'::jsonb),
    now(),
    COALESCE(NULLIF(p_content_family, ''), 'image_dominant'),
    COALESCE(NULLIF(p_layout_family,  ''), 'masonry'),
    COALESCE(NULLIF(p_focus_mode,     ''), 'gallery'),
    NULLIF(p_composition_mode,     ''),
    NULLIF(p_video_duration_class, '')
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$
;
