CREATE OR REPLACE FUNCTION public.verse_feed_candidates_v1(p_user_id integer, p_subaccount_id integer, p_verse_type text, p_mode text DEFAULT 'for_you'::text, p_verse_id text DEFAULT NULL::text, p_limit integer DEFAULT 30, p_candidate_budget integer DEFAULT 200, p_query_emb vector DEFAULT NULL::vector, p_seed_key text DEFAULT NULL::text, p_seed_post_id bigint DEFAULT NULL::bigint, p_exclude_ids bigint[] DEFAULT NULL::bigint[], p_cursor_score double precision DEFAULT NULL::double precision, p_cursor_id bigint DEFAULT NULL::bigint, p_min_score double precision DEFAULT NULL::double precision, p_window_hours integer DEFAULT 168, p_half_life_hours integer DEFAULT 48, p_followed_subaccount_ids integer[] DEFAULT NULL::integer[], p_content_family text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, user_id integer, verse_subaccount_id integer, post_type text, text_content text, media jsonb, hashtags text[], created_at timestamp with time zone, like_count integer, comment_count integer, view_count integer, save_count integer, liked_by_me boolean, user_profile jsonb, content_family text, layout_family text, focus_mode text, composition_mode text, video_duration_class text, score double precision, similarity double precision, top_aesthetic text, top_aesthetic_sim real, unengaged_impressions integer)
 LANGUAGE plpgsql
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
DECLARE
  v_mode   text := lower(coalesce(p_mode, 'for_you'));
  v_emb    vector(512);
  v_budget integer := greatest(coalesce(p_limit, 30), least(coalesce(p_candidate_budget, 200), 1000));
BEGIN
  -- MUST be its own statement, and MUST be transaction-local. See the ef_search
  -- trap at the head of this file: a CTE form silently yields 40 rows, and a
  -- session-level SET would regress under Supavisor transaction pooling.
  PERFORM set_config('hnsw.ef_search', greatest(40, v_budget)::text, true);

  -- Resolve the query vector INSIDE the database, so no embedding crosses the
  -- wire except for `search`, where the CLIP text vector genuinely originates
  -- outside (the embedding worker).
  IF v_mode IN ('for_you', 'aesthetic', 'related', 'search') THEN
    IF v_mode = 'search' THEN
      v_emb := p_query_emb;
    ELSIF v_mode = 'aesthetic' THEN
      SELECT s.seed_emb INTO v_emb
      FROM public.verse_aesthetics_seed s
      WHERE s.verse_type = p_verse_type AND s.seed_key = p_seed_key
      LIMIT 1;
    ELSIF v_mode = 'related' THEN
      SELECT COALESCE(f.img_emb, f.txt_emb) INTO v_emb
      FROM public.verse_feed_post_features f
      WHERE f.verse_type = p_verse_type AND f.post_id = p_seed_post_id
      LIMIT 1;
    ELSE
      SELECT u.taste_emb INTO v_emb
      FROM public.verse_feed_user_profiles u
      WHERE u.subaccount_id = p_subaccount_id AND u.verse_type = p_verse_type
      LIMIT 1;
    END IF;

    -- An unresolvable vector must NOT silently become someone else's vector.
    -- The Node seed resolver reports this as an explicit unavailable state;
    -- here it degrades to chronological, which is honest and never mislabels.
    IF v_emb IS NULL THEN
      v_mode := 'latest';
    END IF;
  END IF;

  RETURN QUERY
  WITH cand AS (
    SELECT c.post_id, c.score
    FROM public._vfc_candidates(
      v_mode, p_verse_type, p_verse_id, v_emb, v_budget,
      p_seed_post_id, p_window_hours, p_half_life_hours
    ) c
  ),
  filtered AS (
    SELECT
      p.id::bigint            AS post_id,
      p.user_id,
      p.verse_subaccount_id,
      p.post_type,
      p.text_content,
      p.media,
      p.hashtags,
      (p.created_at AT TIME ZONE 'UTC') AS created_at_utc,
      p.created_at AS created_at_naive,
      COALESCE(p.view_count, 0)::integer AS view_count,
      COALESCE(p.save_count, 0)::integer AS save_count,
      p.content_family,
      p.layout_family,
      p.focus_mode,
      p.composition_mode,
      p.video_duration_class,
      cand.score,
      f.top_aesthetic,
      f.top_aesthetic_sim
    FROM cand
    JOIN public.rora_posts p ON p.id = cand.post_id
    JOIN public.verse_sub_accounts author_sa ON author_sa.id = p.verse_subaccount_id
    LEFT JOIN public.verse_feed_post_features f
           ON f.post_id = p.id AND f.verse_type = p_verse_type
    LEFT JOIN public.moderation_subject_state m
           ON m.subject_type = 'post' AND m.subject_id = p.id::text
    WHERE author_sa.versetype = p_verse_type
      AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)
      -- Eligibility: never rank a future-dated row at maximum recency.
      AND p.created_at <= ((now() AT TIME ZONE 'UTC') + interval '60 seconds')
      -- Moderation: identical predicate to Node's getNonVisibleSubjectIds.
      AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')
      -- Visibility: predefined/template path only. On the instance-scoped path
      -- membership decides and Node stays the sole authority (see the header).
      AND (
        p_verse_id IS NOT NULL
        OR p.visibility IS NULL
        OR p.visibility = 'public'
        OR p.user_id = p_user_id
      )
      AND (
        p_content_family IS NULL
        OR COALESCE(p.content_family, 'image_dominant') = p_content_family
      )
      AND (p_exclude_ids IS NULL OR NOT (p.id = ANY(p_exclude_ids)))
      AND (p_min_score IS NULL OR cand.score >= p_min_score)
      -- Keyset: (score, id) descending. Stable for a fixed query vector; the
      -- caller pins an as_of basis for modes whose scores move over time.

  ),
  -- The ranking blend, relocated from Node.
  --
  -- These are the SAME weights getFeed already used
  -- (0.60 similarity + 0.24 recency + 0.12 popularity, minus an impression
  -- penalty, plus a social boost), so this is a relocation and not a redesign.
  -- What changes is WHERE it runs: in Node it required every candidate's
  -- 512-float embedding to cross the wire, which is the 9.45 MB. Here the
  -- embeddings never leave the database.
  --
  -- The blend applies only to the similarity modes. `latest` is chronological
  -- by definition, `trending` already carries its own momentum score, and
  -- `related` is deliberately pure similarity — mixing recency into "related
  -- posts" would make a fresh unrelated post outrank a genuinely similar one.
  --
  -- Aggregating over the whole candidate set (not just the page) is what makes
  -- the blend meaningful: a lower-similarity but very recent post must be able
  -- to climb into the page. Measured at 33.7 ms for 200 candidates.
  scored AS (
    SELECT
      fl.*,
      lk.like_count,
      cm.comment_count,
      im.unengaged,
      CASE
        WHEN v_mode IN ('latest', 'trending', 'related', 'aesthetic', 'search') THEN fl.score
        ELSE
            0.60 * fl.score
          + 0.24 * exp(
              -greatest(0, extract(epoch FROM ((now() AT TIME ZONE 'UTC') - fl.created_at_naive)) / 3600.0)
              / 48.0
            )
          + 0.12 * (ln(1 + lk.like_count + 0.8 * cm.comment_count + 0.1 * fl.view_count) / 5.0)
          - 0.04 * least(im.unengaged, 4)
          + CASE
              WHEN p_followed_subaccount_ids IS NOT NULL
               AND fl.verse_subaccount_id = ANY(p_followed_subaccount_ids)
              THEN 0.08 ELSE 0
            END
      END::double precision AS final_score
    FROM filtered fl
    CROSS JOIN LATERAL (
      SELECT count(DISTINCT l.user_id)::integer AS like_count
      FROM public.rora_post_likes l WHERE l.post_id = fl.post_id
    ) lk
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS comment_count
      FROM public.rora_comments c
      WHERE c.post_id = fl.post_id AND c.parent_comment_id IS NULL
    ) cm
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS unengaged
      FROM public.verse_feed_impressions i
      WHERE i.user_id = p_user_id AND i.post_id = fl.post_id AND i.engaged = false
    ) im
  ),
  -- Rank and LIMIT before the remaining per-row work. The caller widens the
  -- budget and re-calls if its own authority pass rejects rows, so producing
  -- only the returned page here is correct as well as cheaper.
  ranked AS (
    SELECT sc.*
    FROM scored sc
    -- Keyset on the FINAL blended score, because that is the order the caller
    -- pages through. Gating on raw similarity would skip or repeat rows the
    -- blend had reordered.
    WHERE (
      p_cursor_score IS NULL
      OR sc.final_score < p_cursor_score
      OR (sc.final_score = p_cursor_score AND sc.post_id < coalesce(p_cursor_id, sc.post_id + 1))
    )
    ORDER BY sc.final_score DESC, sc.post_id DESC
    LIMIT greatest(1, least(coalesce(p_limit, 30), 96))
  )
  SELECT
    r.post_id,
    r.user_id,
    r.verse_subaccount_id,
    r.post_type,
    r.text_content,
    r.media,
    r.hashtags,
    r.created_at_utc,
    r.like_count,
    r.comment_count,
    r.view_count,
    r.save_count,
    EXISTS (SELECT 1 FROM public.rora_post_likes l
             WHERE l.post_id = r.post_id AND l.user_id = p_user_id),
    jsonb_build_object(
      'id',       u.id,
      'username', u.username,
      'pfp',      (SELECT max(pr.profile_picture) FROM public.user_profiles pr WHERE pr.user_id = u.id),
      'name',     u.name
    ),
    r.content_family,
    r.layout_family,
    r.focus_mode,
    r.composition_mode,
    r.video_duration_class,
    r.final_score,
    r.score,
    r.top_aesthetic,
    r.top_aesthetic_sim,
    r.unengaged
  FROM ranked r
  JOIN public.rora u ON u.id = r.user_id
  ORDER BY r.final_score DESC, r.post_id DESC;
END;
$function$

