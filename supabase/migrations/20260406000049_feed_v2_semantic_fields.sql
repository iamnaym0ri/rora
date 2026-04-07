-- Verse System V2 — Phase B1-B
-- Adds Feed V2 semantic fields to rora_posts and rebuilds the post-fetch /
-- post-create / post-update RPCs so that the new columns flow through.
--
-- Decision: contentFamily / layoutFamily / focusMode / compositionMode /
-- videoDurationClass are explicit, never inferred from media URLs.

-- ──────────────────────────────────────────────────────────────────────────
-- 1. New columns on rora_posts
-- ──────────────────────────────────────────────────────────────────────────

ALTER TABLE public.rora_posts
  ADD COLUMN IF NOT EXISTS content_family       text DEFAULT 'image_dominant';

ALTER TABLE public.rora_posts
  ADD COLUMN IF NOT EXISTS layout_family        text DEFAULT 'masonry';

ALTER TABLE public.rora_posts
  ADD COLUMN IF NOT EXISTS focus_mode           text DEFAULT 'gallery';

ALTER TABLE public.rora_posts
  ADD COLUMN IF NOT EXISTS composition_mode     text DEFAULT NULL;

ALTER TABLE public.rora_posts
  ADD COLUMN IF NOT EXISTS video_duration_class text DEFAULT NULL;

-- Backfill: every existing rora_posts row is treated as image_dominant /
-- masonry / gallery, matching the live Aesthetics Verse experience today.
UPDATE public.rora_posts
SET
  content_family = 'image_dominant',
  layout_family  = 'masonry',
  focus_mode     = 'gallery'
WHERE content_family IS NULL OR content_family = '';

-- Make the columns NOT NULL now that they are populated.
ALTER TABLE public.rora_posts
  ALTER COLUMN content_family SET NOT NULL,
  ALTER COLUMN layout_family  SET NOT NULL,
  ALTER COLUMN focus_mode     SET NOT NULL;

-- Value constraints
ALTER TABLE public.rora_posts
  DROP CONSTRAINT IF EXISTS valid_content_family;
ALTER TABLE public.rora_posts
  ADD CONSTRAINT valid_content_family CHECK (
    content_family IN
      ('text_only','text_image','image_dominant','video_long','video_short')
  );

ALTER TABLE public.rora_posts
  DROP CONSTRAINT IF EXISTS valid_layout_family;
ALTER TABLE public.rora_posts
  ADD CONSTRAINT valid_layout_family CHECK (
    layout_family IN ('column','masonry','grid')
  );

ALTER TABLE public.rora_posts
  DROP CONSTRAINT IF EXISTS valid_focus_mode;
ALTER TABLE public.rora_posts
  ADD CONSTRAINT valid_focus_mode CHECK (
    focus_mode IN ('reader','contextual','gallery','watch','rail')
  );

ALTER TABLE public.rora_posts
  DROP CONSTRAINT IF EXISTS valid_composition_mode;
ALTER TABLE public.rora_posts
  ADD CONSTRAINT valid_composition_mode CHECK (
    composition_mode IS NULL
    OR composition_mode IN ('text_first','image_first')
  );

ALTER TABLE public.rora_posts
  DROP CONSTRAINT IF EXISTS valid_video_duration_class;
ALTER TABLE public.rora_posts
  ADD CONSTRAINT valid_video_duration_class CHECK (
    video_duration_class IS NULL
    OR video_duration_class IN ('short','long')
  );

-- ──────────────────────────────────────────────────────────────────────────
-- 2. Helpful indexes for feed-family filtering
-- ──────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS rora_posts_verse_type_content_family_idx
  ON public.rora_posts (verse_type, content_family);

CREATE INDEX IF NOT EXISTS rora_posts_verse_id_content_family_idx
  ON public.rora_posts (verse_id, content_family);

-- ──────────────────────────────────────────────────────────────────────────
-- 3. Rebuild all_verse_posts_with_users_and_likes to surface the V2 columns
-- ──────────────────────────────────────────────────────────────────────────
-- The deployed return shape is fixed; we drop+recreate so the new columns
-- are part of the function's record type.

DROP FUNCTION IF EXISTS public.all_verse_posts_with_users_and_likes(integer, integer);

CREATE OR REPLACE FUNCTION public.all_verse_posts_with_users_and_likes(
  p_user_id integer,
  p_verse_subaccount_id integer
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
  -- V2 — feed semantics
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

    -- V2 columns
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

  GROUP BY
    p.id, u.id,
    p.content_family, p.layout_family, p.focus_mode,
    p.composition_mode, p.video_duration_class
  ORDER BY p.created_at DESC;
$function$;

-- ──────────────────────────────────────────────────────────────────────────
-- 4. Rebuild create_verse_post / update_verse_post to accept V2 fields
-- ──────────────────────────────────────────────────────────────────────────
-- We drop the existing 9-arg / 7-arg signatures and recreate them with five
-- additional optional params at the tail. New params have defaults so
-- existing callers (sharedModels.createVersePost / updateVersePost) keep
-- working unchanged, and the V2-aware service layer can pass the new fields.

DROP FUNCTION IF EXISTS public.create_verse_post(
  integer, integer, text, text, text, jsonb, text[], text, jsonb
);

CREATE OR REPLACE FUNCTION public.create_verse_post(
  p_user_id              integer,
  p_verse_subaccount_id  integer,
  p_verse_type           text,
  p_verse_id             text,
  p_caption              text,
  p_media                jsonb,
  p_hashtags             text[],
  p_visibility           text,
  p_metadata             jsonb,
  p_content_family       text DEFAULT NULL,
  p_layout_family        text DEFAULT NULL,
  p_focus_mode           text DEFAULT NULL,
  p_composition_mode     text DEFAULT NULL,
  p_video_duration_class text DEFAULT NULL
)
RETURNS public.rora_posts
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
$function$;

DROP FUNCTION IF EXISTS public.update_verse_post(
  integer, bigint, text, jsonb, text[], text, jsonb
);

CREATE OR REPLACE FUNCTION public.update_verse_post(
  p_user_id              integer,
  p_post_id              bigint,
  p_caption              text,
  p_media                jsonb,
  p_hashtags             text[],
  p_visibility           text,
  p_metadata             jsonb,
  p_content_family       text DEFAULT NULL,
  p_layout_family        text DEFAULT NULL,
  p_focus_mode           text DEFAULT NULL,
  p_composition_mode     text DEFAULT NULL,
  p_video_duration_class text DEFAULT NULL
)
RETURNS public.rora_posts
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_row public.rora_posts;
BEGIN
  UPDATE public.rora_posts
  SET
    text_content         = NULLIF(p_caption, ''),
    media                = COALESCE(p_media,    media),
    hashtags             = COALESCE(p_hashtags, hashtags),
    visibility           = COALESCE(NULLIF(p_visibility, ''), visibility),
    metadata             = COALESCE(p_metadata, metadata),
    content_family       = COALESCE(NULLIF(p_content_family, ''),   content_family),
    layout_family        = COALESCE(NULLIF(p_layout_family,  ''),   layout_family),
    focus_mode           = COALESCE(NULLIF(p_focus_mode,     ''),   focus_mode),
    composition_mode     = CASE WHEN p_composition_mode IS NULL THEN composition_mode
                                ELSE NULLIF(p_composition_mode, '') END,
    video_duration_class = CASE WHEN p_video_duration_class IS NULL THEN video_duration_class
                                ELSE NULLIF(p_video_duration_class, '') END,
    updated_at  = now()
  WHERE id      = p_post_id
    AND user_id = p_user_id
    AND scope   = 'verse'
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Post not found or not owned';
  END IF;

  RETURN v_row;
END;
$function$;
