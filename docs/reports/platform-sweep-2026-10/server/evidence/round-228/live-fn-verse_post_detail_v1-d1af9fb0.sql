CREATE OR REPLACE FUNCTION public.verse_post_detail_v1(p_post_id bigint, p_user_id integer, p_verse_type text, p_verse_id text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, user_id integer, verse_subaccount_id integer, post_type text, text_content text, media jsonb, hashtags text[], created_at timestamp with time zone, visibility text, metadata jsonb, like_count integer, comment_count integer, view_count integer, save_count integer, liked_by_me boolean, user_profile jsonb, content_family text, layout_family text, focus_mode text, composition_mode text, video_duration_class text, top_aesthetic text, top_aesthetic_sim real, moderation_state text, has_embedding boolean)
 LANGUAGE sql
 STABLE
AS $function$
  SELECT
    p.id::bigint,
    p.user_id,
    p.verse_subaccount_id,
    p.post_type,
    p.text_content,
    p.media,
    p.hashtags,
    (p.created_at AT TIME ZONE 'UTC'),
    p.visibility,
    p.metadata,
    (SELECT count(DISTINCT l.user_id) FROM public.rora_post_likes l WHERE l.post_id = p.id)::integer,
    (SELECT count(*) FROM public.rora_comments c
       WHERE c.post_id = p.id AND c.parent_comment_id IS NULL)::integer,
    COALESCE(p.view_count, 0)::integer,
    COALESCE(p.save_count, 0)::integer,
    EXISTS (SELECT 1 FROM public.rora_post_likes l WHERE l.post_id = p.id AND l.user_id = p_user_id),
    jsonb_build_object(
      'id',       u.id,
      'username', u.username,
      'pfp',      (SELECT max(pr.profile_picture) FROM public.user_profiles pr WHERE pr.user_id = u.id),
      'name',     u.name
    ),
    p.content_family,
    p.layout_family,
    p.focus_mode,
    p.composition_mode,
    p.video_duration_class,
    f.top_aesthetic,
    f.top_aesthetic_sim,
    m.visibility_state,
    (COALESCE(f.img_emb, f.txt_emb) IS NOT NULL) AS has_embedding
  FROM public.rora_posts p
  JOIN public.verse_sub_accounts author_sa ON author_sa.id = p.verse_subaccount_id
  JOIN public.rora u ON u.id = p.user_id
  LEFT JOIN public.verse_feed_post_features f
         ON f.post_id = p.id AND f.verse_type = p_verse_type
  LEFT JOIN public.moderation_subject_state m
         ON m.subject_type = 'post' AND m.subject_id = p.id::text
  WHERE p.id = p_post_id
    AND author_sa.versetype = p_verse_type
    AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)
    AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')
    AND (
      p_verse_id IS NOT NULL
      OR p.visibility IS NULL
      OR p.visibility = 'public'
      OR p.user_id = p_user_id
    );
$function$

