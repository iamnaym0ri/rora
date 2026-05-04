-- Mirror of supabase/migrations/20260425000059_self_verse_feed_v2.sql
-- Self-Verse Rebuild Phase 3: instance-scoped post-fetch RPC.
-- See docs/self-verse-rebuild/phase-3/PHASE_3_READ_PATH_MODEL.md

DROP FUNCTION IF EXISTS public.all_verse_posts_with_users_and_likes_v2(integer, integer, text);

CREATE OR REPLACE FUNCTION public.all_verse_posts_with_users_and_likes_v2(
  p_user_id integer,
  p_verse_subaccount_id integer,
  p_verse_id_filter text DEFAULT NULL
)
RETURNS TABLE (
  id                    integer,
  user_id               integer,
  verse_subaccount_id   integer,
  post_type             text,
  text_content          text,
  media                 jsonb,
  hashtags              text[],
  created_at            timestamp with time zone,
  like_count            integer,
  comment_count         integer,
  view_count            integer,
  save_count            integer,
  liked_by_me           boolean,
  user_profile          jsonb,
  content_family        text,
  layout_family         text,
  focus_mode            text,
  composition_mode      text,
  video_duration_class  text
)
LANGUAGE sql
STABLE
AS $function$
  WITH ctx AS (
    SELECT vsa.versetype AS verse_type
    FROM public.verse_sub_accounts vsa
    WHERE vsa.id = p_verse_subaccount_id
  )
  SELECT
    p.id,
    p.user_id,
    p.verse_subaccount_id,
    p.post_type,
    p.text_content,
    p.media,
    p.hashtags,
    p.created_at,

    count(distinct l.user_id)::integer AS like_count,
    count(distinct c.id) FILTER (WHERE c.parent_comment_id IS NULL)::integer AS comment_count,
    COALESCE(p.view_count, 0)::integer AS view_count,
    COALESCE(p.save_count, 0)::integer AS save_count,
    COALESCE(bool_or(l.user_id = p_user_id), false) AS liked_by_me,

    jsonb_build_object(
      'id',       u.id,
      'username', u.username,
      'pfp',      max(pr.profile_picture),
      'name',     u.name
    ) AS user_profile,

    p.content_family,
    p.layout_family,
    p.focus_mode,
    p.composition_mode,
    p.video_duration_class

  FROM public.rora_posts p
  JOIN public.verse_sub_accounts author_sa ON author_sa.id = p.verse_subaccount_id
  JOIN ctx ON ctx.verse_type = author_sa.versetype
  JOIN public.rora u ON u.id = p.user_id
  LEFT JOIN public.rora_post_likes l ON l.post_id = p.id
  LEFT JOIN public.rora_comments c ON c.post_id = p.id
  LEFT JOIN public.user_profiles pr ON pr.user_id = u.id

  WHERE
    (p_verse_id_filter IS NULL OR p.verse_id = p_verse_id_filter)

  GROUP BY
    p.id, u.id,
    p.content_family, p.layout_family, p.focus_mode,
    p.composition_mode, p.video_duration_class
  ORDER BY p.created_at DESC;
$function$;
