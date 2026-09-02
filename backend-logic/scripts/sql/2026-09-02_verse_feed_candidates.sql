-- =====================================================================
-- 2026-09-02 — Aesthetic + Self-Verse Data Pipeline Reconstruction,
--              Phase 1: bounded candidate selection primitives
-- =====================================================================
--
-- Background
-- ----------
-- The Aesthetic Feed never returned faster than 2,326 ms across 24 production
-- samples while /rora/main/me stayed at 273-500 ms. The cause is not a slow
-- query: `all_verse_posts_with_users_and_likes` executes server-side in ~35 ms
-- (EXPLAIN ANALYZE, all shared-buffer hits, zero disk reads). The cause is that
-- the handler asks for the ENTIRE corpus and then does the selection in Node:
--
--     pool RPC ................ 3,006 rows / 2.6 MB  (capped at 1,000 by
--                               PostgREST, so 66% of the corpus is invisible
--                               to ranking)
--     feature reads ........... `select *` over verse_feed_post_features,
--                               which carries TWO vector(512) columns.
--                               One 400-id chunk measured 3.84 MB.
--     total per request ....... ~10.5 MB across ~13 blocking round trips
--
-- Meanwhile `verse_feed_post_features` ALREADY carries HNSW indexes on img_emb
-- and txt_emb, and `verse_aesthetics_seed.seed_emb` carries an ivfflat index.
-- The request path used none of them. Measured against this same database:
--
--     HNSW top-30, query = taste_emb ............ 1.37 ms
--     HNSW top-30, query = canonical seed_emb ... 0.99 ms
--     HNSW top-30, query = a post's img_emb ..... 1.56 ms
--     KNN(200) + moderation + hydration -> 30 ... 1.99 ms, 21 KB
--
-- So this artifact does not build vector search. It starts USING the index that
-- already exists, so embeddings never leave the database.
--
-- What this artifact installs
-- ---------------------------
--     _vfc_candidates_vector   private  bounded KNN id selection
--     _vfc_candidates_latest   private  bounded chronological id selection
--     _vfc_candidates_trending private  bounded momentum id selection
--     verse_feed_candidates_v1 public   dispatch + shared hydration contract
--     verse_post_detail_v1     public   ONE post by primary key (Post Focus)
--     three supporting indexes
--
-- Nothing is dropped or altered. The legacy RPCs
-- (all_verse_posts_with_users_and_likes / _v2, aesthetic_knn_post_ids,
-- aesthetic_related_post_ids) are UNTOUCHED and remain the live path until a
-- later phase migrates callers. This artifact is applied "dark": no route calls
-- these functions when it lands.
--
-- ---------------------------------------------------------------------
-- THE ef_search TRAP  (measured, and the reason for LANGUAGE plpgsql)
-- ---------------------------------------------------------------------
-- pgvector's HNSW scan returns at most `hnsw.ef_search` rows, default 40. A
-- query with LIMIT 200 silently returns 40 rows with NO error:
--
--     LIMIT   default ef_search=40   ef_search sized   server
--       50            40                   50          2.4 ms
--      100            40                  100          1.9 ms
--      200            40                  200         17.8 ms
--      300            40                  300         16.0 ms
--
-- Over-fetch-then-filter is the entire basis for applying moderation and
-- visibility after candidate selection, so a silent collapse to 40 would
-- quietly under-fill every page.
--
-- Three forms were tested live; only one works:
--
--     no setting ............................... 40 rows
--     set_config(...) inside a CTE ............. 40 rows  (the GUC is not
--                                                applied before the index scan)
--     set_config(..., true) as a SEPARATE stmt . 200 rows, no leak past commit
--
-- A `LANGUAGE sql` body cannot execute a statement before its query, so the
-- dispatcher below is `LANGUAGE plpgsql` and calls set_config as its own
-- statement. It is deliberately NOT marked STABLE: it sets a GUC.
--
-- The third form is transaction-local, which also matters for the future OVH
-- data plane: that path runs through Supavisor TRANSACTION mode on :6543,
-- where session state does not survive between transactions. A session-level
-- `SET` would work on managed Supabase today and then silently regress to 40
-- candidates after cutover.
--
-- ---------------------------------------------------------------------
-- THE created_at TIMEZONE TRAP  (measured; why eligibility is explicit)
-- ---------------------------------------------------------------------
-- `rora_posts.created_at` is `timestamp WITHOUT time zone`. A direct PostgREST
-- read serializes it with no timezone designator:
--
--     "2026-09-02T00:02:37.849098"
--
-- Per the ECMAScript spec a date-time string with no offset is parsed as LOCAL
-- time, so on a UTC-7 process `new Date(...)` places it 7 hours in the FUTURE.
-- The old scoring then computes `ageHrs = max(0, (now - createdAt)/3600000)`,
-- which clamps a "future" post to age 0 and gives it exp(0) = MAXIMUM recency.
-- That is the measured cause of future-dated posts dominating the rail.
--
-- Two consequences are handled here:
--   1. Every function returns `created_at` as an unambiguous timestamptz,
--      canonicalized with `AT TIME ZONE 'UTC'`, so no consumer can misparse it.
--   2. Eligibility is evaluated in SQL against now(), and a post whose
--      eligibility time is in the future is EXCLUDED rather than ranked at
--      maximum recency. A 60-second tolerance absorbs benign clock skew.
--
-- ---------------------------------------------------------------------
-- AUTHORITY MODEL — SQL optimizes, Node decides
-- ---------------------------------------------------------------------
-- The backend connects with privileged credentials, so RLS cannot rescue a
-- policy drift in this SQL. These functions therefore apply only constraints
-- that are provably NO STRICTER than the Node authority
-- (filterPostsByPrivateAccess / evaluateSelfVersePostVisibility), because a
-- filter stricter than Node's would silently delete content that a viewer is
-- entitled to see, and no over-fetch can recover it.
--
-- Applied here:
--   * moderation_subject_state — identical to Node's getNonVisibleSubjectIds.
--   * rora_posts.visibility — ONLY on the predefined/template path, matching
--     the existing RLS predicate (public OR own). On the instance-scoped path
--     the visibility vocabulary is richer (members / owner_only / Reader
--     soft-archive) and membership decides it, so this SQL applies NO
--     visibility filter there and Node remains the sole authority.
--
-- Deliberately NOT applied here:
--   * Account privacy / mutual-follow. Node allows a private owner's posts
--     through for a mutual follower; expressing that here would either
--     duplicate follow-graph logic in two places or be stricter than Node.
--     There are currently 0 private subaccounts, so pushing it down buys
--     nothing measurable and risks exactly the regression described above.
--     Node keeps this authority; the candidate budget absorbs the difference.
--
-- Callers MUST still run the Node visibility pass over the returned rows and
-- widen the budget if the page under-fills. These functions are a fast, safe
-- pre-filter, not the authority.
--
-- Apply:
--     psql "$DATABASE_URL" -f backend-logic/scripts/sql/2026-09-02_verse_feed_candidates.sql
--
-- Rollback: see the block at the foot of this file.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Supporting indexes
-- ---------------------------------------------------------------------

-- The legacy pool RPC sorts the whole corpus by created_at DESC and spills:
-- "Sort Method: external merge  Disk: 2768kB". This index serves both that
-- legacy sort and the new `latest` mode's keyset scan.
CREATE INDEX IF NOT EXISTS rora_posts_verse_created_id_idx
  ON public.rora_posts (verse_id, created_at DESC, id DESC);

-- The impression penalty joins per (user, post) over unengaged rows only.
CREATE INDEX IF NOT EXISTS verse_feed_impressions_user_post_unengaged_idx
  ON public.verse_feed_impressions (user_id, post_id)
  WHERE engaged = false;

-- Trending reads a recent window of events per verse_type.
CREATE INDEX IF NOT EXISTS verse_feed_events_verse_created_idx
  ON public.verse_feed_events (verse_type, created_at DESC);

-- The text-only fallback branch of _vfc_candidates_vector scans rows where
-- img_emb IS NULL. The existing global txt_emb HNSW index cannot serve that
-- restriction, so without this partial index the fallback branch degrades to a
-- sequential scan on every vector request — including the common case where the
-- corpus contains no text-only rows at all and the branch returns nothing.
CREATE INDEX IF NOT EXISTS verse_feed_post_features_txt_only_hnsw
  ON public.verse_feed_post_features USING hnsw (txt_emb vector_cosine_ops)
  WHERE img_emb IS NULL AND txt_emb IS NOT NULL;

-- ---------------------------------------------------------------------
-- 2. Private candidate selectors
--
-- Each returns ONLY (post_id, score) for a bounded set. Selection is separated
-- from hydration so each workload gets the plan and index it deserves, and so
-- the expensive like/comment aggregation runs over ~200 candidate rows instead
-- of the entire corpus — which is the actual defect being removed.
-- ---------------------------------------------------------------------

-- Bounded KNN. Serves for_you / aesthetic / related / search: the mode differs
-- only in where the query vector comes from, which the dispatcher resolves.
--
-- `img_emb` is preferred and `txt_emb` is the fallback, matching the Node
-- helper getFeatEmbedding. That fallback is real and load-bearing: the worker
-- sets img_emb = None for a text-only post and still computes txt_emb, so
-- dropping it would make text-only posts unable to participate.
-- The img/txt preference is expressed as TWO indexable branches rather than
-- `ORDER BY COALESCE(img_emb, txt_emb) <=> q`. That looks equivalent and is
-- not: an index on img_emb cannot serve an ordering over a COALESCE
-- expression, so the COALESCE form can never use the HNSW index at all.
--
-- Measured warm on this database (median of 5, corpus 3,006 rows):
--
--   LIMIT 30 (a real page):
--     ORDER BY COALESCE(img_emb, txt_emb) <=> q ....  15.5 ms   Seq Scan
--     ORDER BY img_emb <=> q .......................   0.8 ms   HNSW index
--     this two-branch selector .....................   1.5 ms   HNSW index
--
--   LIMIT 200 (candidate budget):
--     all three ....................................  15-26 ms  Seq Scan
--
-- At a 200-row budget the planner reasonably prefers a sequential scan: 200 of
-- 3,006 rows is a large enough fraction that a full scan beats an index
-- traversal. That flips back to the index as the corpus grows, which is exactly
-- when it matters. At page-size limits the difference is already ~19x.
--
-- Branch one takes rows that have an image embedding; branch two takes ONLY
-- rows without one, so a row is never scored twice and "prefer img_emb, fall
-- back to txt_emb" is preserved exactly. Both branches order by a real column,
-- so each can use an index — branch two needs the partial index added in
-- section 1, because the global txt_emb index cannot serve a scan restricted to
-- `img_emb IS NULL`.
CREATE OR REPLACE FUNCTION public._vfc_candidates_vector(
  p_verse_type        text,
  p_query_emb         vector(512),
  p_candidate_budget  integer,
  p_exclude_post_id   bigint DEFAULT NULL
)
RETURNS TABLE (post_id bigint, score double precision)
LANGUAGE sql
STABLE
AS $$
  WITH bounded AS (SELECT greatest(1, least(coalesce(p_candidate_budget, 200), 1000)) AS n),
  by_image AS (
    SELECT f.post_id::bigint AS post_id,
           (1 - (f.img_emb <=> p_query_emb))::double precision AS score
    FROM public.verse_feed_post_features f
    WHERE f.verse_type = p_verse_type
      AND f.img_emb IS NOT NULL
      AND (p_exclude_post_id IS NULL OR f.post_id <> p_exclude_post_id)
    ORDER BY f.img_emb <=> p_query_emb
    LIMIT (SELECT n FROM bounded)
  ),
  by_text AS (
    SELECT f.post_id::bigint AS post_id,
           (1 - (f.txt_emb <=> p_query_emb))::double precision AS score
    FROM public.verse_feed_post_features f
    WHERE f.verse_type = p_verse_type
      AND f.img_emb IS NULL
      AND f.txt_emb IS NOT NULL
      AND (p_exclude_post_id IS NULL OR f.post_id <> p_exclude_post_id)
    ORDER BY f.txt_emb <=> p_query_emb
    LIMIT (SELECT n FROM bounded)
  )
  SELECT m.post_id, m.score
  FROM (SELECT * FROM by_image UNION ALL SELECT * FROM by_text) m
  ORDER BY m.score DESC, m.post_id DESC
  LIMIT (SELECT n FROM bounded);
$$;

-- Bounded chronological selection. No vector, no ef_search concern.
-- Eligibility is applied HERE rather than after selection so a future-dated row
-- cannot consume a candidate slot.
CREATE OR REPLACE FUNCTION public._vfc_candidates_latest(
  p_verse_type        text,
  p_verse_id          text,
  p_candidate_budget  integer
)
RETURNS TABLE (post_id bigint, score double precision)
LANGUAGE sql
STABLE
AS $$
  SELECT
    p.id::bigint,
    extract(epoch FROM (p.created_at AT TIME ZONE 'UTC'))::double precision AS score
  FROM public.rora_posts p
  JOIN public.verse_sub_accounts author_sa ON author_sa.id = p.verse_subaccount_id
  WHERE author_sa.versetype = p_verse_type
    AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)
    AND p.created_at <= ((now() AT TIME ZONE 'UTC') + interval '60 seconds')
  ORDER BY p.created_at DESC, p.id DESC
  LIMIT greatest(1, least(coalesce(p_candidate_budget, 200), 1000));
$$;

-- Bounded momentum selection.
--
-- This is a RATE, not a lifetime total: weighted activity inside the primary
-- window, decayed by event age. The old surface ranked 66% viewer-taste
-- affinity + 22% pool-normalized LIFETIME engagement + 12% creation recency,
-- which is not a trending contract — and its dominant term is dead on new
-- content, because the evolved worker leaves aesthetic_vec empty (21 of 21
-- rows in the newest month are '{}').
--
-- Viewer taste is deliberately absent. Event weights mirror
-- verseArch/shared/trendingContract.js; the floors and the insufficient_signal
-- decision live in that module, because they are a product contract rather
-- than a query concern.
CREATE OR REPLACE FUNCTION public._vfc_candidates_trending(
  p_verse_type        text,
  p_verse_id          text,
  p_window_hours      integer,
  p_half_life_hours   integer,
  p_candidate_budget  integer
)
RETURNS TABLE (post_id bigint, score double precision)
LANGUAGE sql
STABLE
AS $$
  WITH windowed AS (
    SELECT
      e.post_id::bigint AS post_id,
      sum(
        CASE lower(e.event_type)
          WHEN 'view'    THEN 0.05
          WHEN 'open'    THEN 0.30
          WHEN 'like'    THEN 1.00
          WHEN 'save'    THEN 1.20
          WHEN 'comment' THEN 1.50
          WHEN 'share'   THEN 2.00
          ELSE 0
        END
        * exp(
            -extract(epoch FROM (now() - e.created_at))
            / (greatest(1, coalesce(p_half_life_hours, 48)) * 3600.0)
          )
      )::double precision AS momentum
    FROM public.verse_feed_events e
    WHERE e.verse_type = p_verse_type
      AND e.post_id IS NOT NULL
      AND e.created_at > now() - make_interval(hours => greatest(1, coalesce(p_window_hours, 168)))
    GROUP BY e.post_id
  )
  SELECT w.post_id, w.momentum
  FROM windowed w
  JOIN public.rora_posts p ON p.id = w.post_id
  JOIN public.verse_sub_accounts author_sa ON author_sa.id = p.verse_subaccount_id
  WHERE author_sa.versetype = p_verse_type
    AND (p_verse_id IS NULL OR p.verse_id = p_verse_id)
    AND p.created_at <= ((now() AT TIME ZONE 'UTC') + interval '60 seconds')
    AND w.momentum > 0
  ORDER BY w.momentum DESC, w.post_id DESC
  LIMIT greatest(1, least(coalesce(p_candidate_budget, 200), 1000));
$$;

-- Mode dispatch for candidate selection.
--
-- This exists as its own plpgsql function for a specific reason: expressing the
-- dispatch as `SELECT ... FROM vector_fn(...) WHERE mode='x' UNION ALL SELECT
-- ... FROM latest_fn(...) WHERE mode='y'` would EXECUTE every branch, because a
-- set-returning function in FROM is evaluated regardless of an unrelated WHERE
-- predicate. That would run a KNN with a NULL query vector on every `latest`
-- request. An IF/ELSIF keeps exactly one selector running per call while each
-- branch remains its own SQL function, so the planner still gets the right plan
-- and index per workload.
CREATE OR REPLACE FUNCTION public._vfc_candidates(
  p_mode              text,
  p_verse_type        text,
  p_verse_id          text,
  p_query_emb         vector(512),
  p_candidate_budget  integer,
  p_seed_post_id      bigint,
  p_window_hours      integer,
  p_half_life_hours   integer
)
RETURNS TABLE (post_id bigint, score double precision)
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF p_mode = 'latest' THEN
    RETURN QUERY SELECT * FROM public._vfc_candidates_latest(p_verse_type, p_verse_id, p_candidate_budget);
  ELSIF p_mode = 'trending' THEN
    RETURN QUERY SELECT * FROM public._vfc_candidates_trending(p_verse_type, p_verse_id, p_window_hours, p_half_life_hours, p_candidate_budget);
  ELSE
    RETURN QUERY SELECT * FROM public._vfc_candidates_vector(p_verse_type, p_query_emb, p_candidate_budget, p_seed_post_id);
  END IF;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Public dispatcher + shared hydration contract
-- ---------------------------------------------------------------------
--
-- One public contract; mode-specific selection underneath. The hydration half
-- is shared so every mode returns the identical row shape, and it deliberately
-- reuses the legacy RPC's aggregation semantics — count(DISTINCT liker),
-- top-level comments only, the same author jsonb — because that aggregation
-- was never the defect. The defect was running it over the whole corpus.
--
-- NEVER returns an embedding column. Embeddings are the 9.45 MB.
-- The signature gained p_followed_subaccount_ids after first install; adding a
-- trailing defaulted parameter would leave the old arity resolvable and make
-- calls ambiguous, so the previous signature is dropped explicitly. Safe: this
-- artifact has never had a caller.
DROP FUNCTION IF EXISTS public.verse_feed_candidates_v1(
  integer, integer, text, text, text, integer, integer, vector, text, bigint,
  bigint[], double precision, bigint, double precision, integer, integer
);
DROP FUNCTION IF EXISTS public.verse_feed_candidates_v1(
  integer, integer, text, text, text, integer, integer, vector, text, bigint,
  bigint[], double precision, bigint, double precision, integer, integer, integer[]
);

CREATE OR REPLACE FUNCTION public.verse_feed_candidates_v1(
  p_user_id           integer,
  p_subaccount_id     integer,
  p_verse_type        text,
  p_mode              text    DEFAULT 'for_you',
  p_verse_id          text    DEFAULT NULL,
  p_limit             integer DEFAULT 30,
  p_candidate_budget  integer DEFAULT 200,
  p_query_emb         vector(512) DEFAULT NULL,
  p_seed_key          text    DEFAULT NULL,
  p_seed_post_id      bigint  DEFAULT NULL,
  p_exclude_ids       bigint[] DEFAULT NULL,
  p_cursor_score      double precision DEFAULT NULL,
  p_cursor_id         bigint  DEFAULT NULL,
  p_min_score         double precision DEFAULT NULL,
  p_window_hours      integer DEFAULT 168,
  p_half_life_hours   integer DEFAULT 48,
  -- Viewer's followed author subaccounts, for the social boost term. Passed in
  -- rather than joined because the follow set lives in a jsonb column on
  -- verse_sub_accounts and the caller already loads it for other purposes.
  p_followed_subaccount_ids integer[] DEFAULT NULL,
  -- Feed-V2 content family. EVERY self-verse declares one in its compiled
  -- manifest (measured: 29 text_image, 17 text_only, 14 image_dominant, and
  -- none without), so a candidate path that could not filter on it declined
  -- every self-verse to the legacy corpus traversal.
  p_content_family    text    DEFAULT NULL
)
RETURNS TABLE (
  id                  bigint,
  user_id             integer,
  verse_subaccount_id integer,
  post_type           text,
  text_content        text,
  media               jsonb,
  hashtags            text[],
  created_at          timestamptz,
  like_count          integer,
  comment_count       integer,
  view_count          integer,
  save_count          integer,
  liked_by_me         boolean,
  user_profile        jsonb,
  content_family      text,
  layout_family       text,
  focus_mode          text,
  composition_mode    text,
  video_duration_class text,
  score               double precision,
  similarity          double precision,
  top_aesthetic       text,
  top_aesthetic_sim   real,
  unengaged_impressions integer
)
LANGUAGE plpgsql
-- NOT marked STABLE: the body sets a transaction-local GUC.
AS $$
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
        WHEN v_mode IN ('latest', 'trending', 'related') THEN fl.score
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
$$;

-- ---------------------------------------------------------------------
-- 4. Post Focus — one post by primary key
-- ---------------------------------------------------------------------
--
-- Post Focus currently fetches the ENTIRE 1,000-row pool and then locates the
-- requested post with `Array.find` in JavaScript, measured at p50 3,826 ms for
-- a 10 KB response. This function is that lookup done as a lookup.
--
-- Same authority model as above: moderation and the predefined-path visibility
-- predicate are applied; account privacy remains Node's.
-- Return type changed (has_embedding added), so the prior definition is
-- dropped rather than replaced. Safe: this artifact has never had a caller.
DROP FUNCTION IF EXISTS public.verse_post_detail_v1(bigint, integer, text, text);

CREATE OR REPLACE FUNCTION public.verse_post_detail_v1(
  p_post_id       bigint,
  p_user_id       integer,
  p_verse_type    text,
  p_verse_id      text DEFAULT NULL
)
RETURNS TABLE (
  id                  bigint,
  user_id             integer,
  verse_subaccount_id integer,
  post_type           text,
  text_content        text,
  media               jsonb,
  hashtags            text[],
  created_at          timestamptz,
  visibility          text,
  metadata            jsonb,
  like_count          integer,
  comment_count       integer,
  view_count          integer,
  save_count          integer,
  liked_by_me         boolean,
  user_profile        jsonb,
  content_family      text,
  layout_family       text,
  focus_mode          text,
  composition_mode    text,
  video_duration_class text,
  top_aesthetic       text,
  top_aesthetic_sim   real,
  moderation_state    text,
  -- Explicit, because it cannot be inferred from top_aesthetic: 1,247 of 3,024
  -- rows carry an embedding but no label. A caller deciding whether related
  -- posts are even possible needs this, not a proxy.
  has_embedding       boolean
)
LANGUAGE sql
STABLE
AS $$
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
$$;

-- ---------------------------------------------------------------------
-- 5. Exposure posture
-- ---------------------------------------------------------------------
-- These functions read across moderation and visibility state, so they are
-- service_role only, matching the posture of the tables they read
-- (verse_feed_post_features and verse_aesthetics_seed are both in the
-- 2026-08-21 hardening pass's RLS-enabled / service_role-only set). The browser
-- never reaches PostgREST directly; the backend is the only caller.
REVOKE ALL ON FUNCTION public._vfc_candidates_vector(text, vector, integer, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._vfc_candidates_latest(text, text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._vfc_candidates_trending(text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._vfc_candidates(text, text, text, vector, integer, bigint, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verse_feed_candidates_v1(integer, integer, text, text, text, integer, integer, vector, text, bigint, bigint[], double precision, bigint, double precision, integer, integer, integer[], text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verse_post_detail_v1(bigint, integer, text, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public._vfc_candidates_vector(text, vector, integer, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public._vfc_candidates_latest(text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public._vfc_candidates_trending(text, text, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public._vfc_candidates(text, text, text, vector, integer, bigint, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.verse_feed_candidates_v1(integer, integer, text, text, text, integer, integer, vector, text, bigint, bigint[], double precision, bigint, double precision, integer, integer, integer[], text) TO service_role;
GRANT EXECUTE ON FUNCTION public.verse_post_detail_v1(bigint, integer, text, text) TO service_role;

COMMIT;

-- =====================================================================
-- ROLLBACK
-- =====================================================================
-- Every object here is additive; nothing existing was altered or dropped, so
-- rollback is a clean drop. The legacy RPCs remain the live path throughout
-- Phase 1, so dropping these restores the prior state exactly.
--
-- BEGIN;
--   DROP FUNCTION IF EXISTS public.verse_post_detail_v1(bigint, integer, text, text);
--   DROP FUNCTION IF EXISTS public.verse_feed_candidates_v1(integer, integer, text, text, text, integer, integer, vector, text, bigint, bigint[], double precision, bigint, double precision, integer, integer, integer[], text);
--   DROP FUNCTION IF EXISTS public._vfc_candidates(text, text, text, vector, integer, bigint, integer, integer);
--   DROP FUNCTION IF EXISTS public._vfc_candidates_trending(text, text, integer, integer, integer);
--   DROP FUNCTION IF EXISTS public._vfc_candidates_latest(text, text, integer);
--   DROP FUNCTION IF EXISTS public._vfc_candidates_vector(text, vector, integer, bigint);
--   DROP INDEX IF EXISTS public.verse_feed_post_features_txt_only_hnsw;
--   DROP INDEX IF EXISTS public.verse_feed_events_verse_created_idx;
--   DROP INDEX IF EXISTS public.verse_feed_impressions_user_post_unengaged_idx;
--   DROP INDEX IF EXISTS public.rora_posts_verse_created_id_idx;
-- COMMIT;
-- =====================================================================
