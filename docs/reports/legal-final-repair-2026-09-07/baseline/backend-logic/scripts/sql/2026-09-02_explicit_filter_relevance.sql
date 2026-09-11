-- ─────────────────────────────────────────────────────────────────────────────
-- Explicit filter relevance: match-first ordering for a chosen aesthetic
--
-- MEASURED PROBLEM
-- ----------------
-- Picking an aesthetic filter returned 12 posts no matter what, including for
-- aesthetics with no matching content at all:
--
--     seed           labelled posts   returned
--     old_money            0             12
--     art_studio           0             12
--     brick_gothic         1             12
--     kidcore              1             12
--
-- and the 12 were not ordered by how well they matched. Both follow from one
-- CASE in verse_feed_candidates_v1: `aesthetic` and `search` fell into the
-- for_you blend
--
--     0.60*similarity + 0.24*recency + 0.12*popularity - impressions + follow
--
-- so a recent popular post outranked a genuinely better match, and with no
-- relevance floor the KNN simply returned the nearest 12 rows in the corpus
-- however far away they were.
--
-- `related` was already exempt, for exactly the stated reason: "mixing recency
-- into related posts would make a fresh unrelated post outrank a genuinely
-- similar one." That reasoning applies verbatim to a filter the user chose and
-- to a query the user typed. This extends the exemption to them.
--
-- WHY A BLEND IS STILL RIGHT FOR for_you
-- --------------------------------------
-- for_you is a discovery surface with no stated intent, so recency and
-- popularity are legitimate inputs. An explicit filter HAS a stated intent, and
-- the intent is "show me this aesthetic".
--
-- CALIBRATION (measured, cosine similarity to the seed vector)
-- -----------------------------------------------------------
--     seed           labelled   top-1   top-12
--     streetwear         87     0.350   0.296
--     goth               85     0.349   0.316
--     cottagecore        36     0.333   0.293
--     y2k                11     0.302   0.277
--     signal_loss         5     0.323   0.239
--     brick_gothic        1     0.271   0.199
--     old_money           0     0.250   0.226
--     art_studio          0     0.256   0.209
--
-- Rich aesthetics hold >= 0.293 at rank 12; aesthetics with no content are at
-- 0.226 or below by then. The floor is applied by the CALLER as p_min_score
-- (already a parameter, never yet passed) so it stays tunable without a
-- migration. Counts above a 0.26 floor land almost exactly on real depth:
-- old_money 0, art_studio 0, brick_gothic 1, kidcore 1, signal_loss 7.
--
-- The honest consequence is fewer results for a thin aesthetic, which is the
-- correct answer: "still growing", not twelve posts that do not match.
--
-- Idempotent: CREATE OR REPLACE of one function, no signature change, no data
-- touched. Rollback restores the previous CASE.
-- ─────────────────────────────────────────────────────────────────────────────

DO $migration$
DECLARE
  v_src text;
  v_new text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO v_src
  FROM pg_proc WHERE proname = 'verse_feed_candidates_v1'
    AND pronamespace = 'public'::regnamespace;

  IF v_src IS NULL THEN
    RAISE EXCEPTION 'verse_feed_candidates_v1 not found';
  END IF;

  IF position('WHEN v_mode IN (''latest'', ''trending'', ''related'') THEN fl.score' in v_src) = 0 THEN
    IF position('WHEN v_mode IN (''latest'', ''trending'', ''related'', ''aesthetic'', ''search'') THEN fl.score' in v_src) > 0 THEN
      RAISE NOTICE 'already applied';
      RETURN;
    END IF;
    RAISE EXCEPTION 'expected blend CASE not found; refusing to patch blindly';
  END IF;

  v_new := replace(
    v_src,
    'WHEN v_mode IN (''latest'', ''trending'', ''related'') THEN fl.score',
    'WHEN v_mode IN (''latest'', ''trending'', ''related'', ''aesthetic'', ''search'') THEN fl.score'
  );

  EXECUTE v_new;
  RAISE NOTICE 'explicit filter relevance applied';
END
$migration$;

-- ─────────────────────────────────────────────────────────────────────────────
-- ROLLBACK — put `aesthetic` and `search` back into the for_you blend.
--
-- DO $rollback$
-- DECLARE v_src text; BEGIN
--   SELECT pg_get_functiondef(oid) INTO v_src FROM pg_proc
--    WHERE proname='verse_feed_candidates_v1' AND pronamespace='public'::regnamespace;
--   EXECUTE replace(v_src,
--     'WHEN v_mode IN (''latest'', ''trending'', ''related'', ''aesthetic'', ''search'') THEN fl.score',
--     'WHEN v_mode IN (''latest'', ''trending'', ''related'') THEN fl.score');
-- END $rollback$;
