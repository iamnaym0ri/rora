-- THE PUBLICATION GATE — a held post is held from the instant it exists
-- (Track B / Phase 7.5, §5)
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Applied to the isolated proof database
-- and verified there. Additive: one function, one trigger. No existing column,
-- constraint, grant, RLS posture or function is changed.
--
-- ─── THE GAP THIS CLOSES ────────────────────────────────────────────────────
--
-- Every moderation hook in this codebase runs AFTER the row is committed. The
-- integration layer says so in its own header: "Write-time: called after
-- content is persisted, evaluates and applies decision." That is a gap, and
-- `readFilter.annotateItem` decides how wide:
--
--     const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
--
-- A post with NO moderation row reads as VISIBLE. So between the INSERT and
-- the hook's UPDATE, a post is fully public — to a concurrent feed request, to
-- a search materialisation, to anything. The window is small and it is not
-- zero, and "small" is not a property anyone can rely on under load.
--
-- Writing the held state from the application cannot close it, because the id
-- does not exist until the insert returns. Doing it in a trigger does: the
-- state row and the post row are the same transaction, so there is no instant
-- at which the post exists without its verdict.
--
-- ─── WHY IT IS NOT UNCONDITIONAL ────────────────────────────────────────────
--
-- The brief is explicit that the manual-review fallback applies "to content
-- requiring an unresolved check, rather than freezing every unrelated action in
-- the app". A trigger that held every post would do exactly that, and would
-- also hold posts written by any code path that never learned about the gate —
-- fail-closed into a product that does not work.
--
-- So the DECISION is made in `publicationGate.js` before the insert, where the
-- text and the media list are already in hand, and is carried into the insert
-- as `metadata.moderationGate`. The trigger only MATERIALISES it. The decision
-- and the row it applies to arrive together or not at all.
--
-- A post whose metadata carries no gate block is untouched, so every existing
-- write path keeps working exactly as it does now. That is what makes this
-- safe to apply before the code that writes the block is everywhere.
--
-- ─── WHY `soft_hidden` AND `pending_review` TOGETHER ────────────────────────
--
-- Both are needed, for two different readers, and picking one would leave a
-- hole in whichever reader it did not satisfy:
--
--   * `readFilter.annotateItem` branches on `decision_state = 'pending_review'`
--     and gives the author an "under review" notice, a moderator the full
--     content with audit markers, and everyone else nothing. That is precisely
--     the brief's requirement that authors see truthful states and can recover
--     work while other readers cannot retrieve it.
--
--   * the Verse candidate feed does NOT use that filter. It enforces moderation
--     inside `verse_feed_candidates_v1`, which tests `visibility_state` alone:
--         AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')
--     A held post with `visibility_state = 'visible'` would sail straight
--     through it. `soft_hidden` is what that query is looking at.
--
-- No new vocabulary is invented: both values are already in the table's CHECK
-- constraints and already understood by every reader.

BEGIN;

CREATE OR REPLACE FUNCTION public.rora_post_publication_hold_v1()
  RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- Only a post the gate asked to hold. Anything else is left alone.
  --
  -- FAIL CLOSED, and deliberately NOT the strictness `isSensitiveMetadata`
  -- uses. That one insists on a real boolean `true`, correctly, because it
  -- decides a blur: guessing at a malformed value there is how a half-built
  -- feature comes to look like it works. This decides whether unscreened
  -- material is public, and the two errors are not symmetric — a post wrongly
  -- held is an author waiting for a review, a post wrongly published is the
  -- thing the gate exists to stop.
  --
  -- So: the key being ABSENT means no hold, an explicit `false` or `null`
  -- means no hold, and ANY other value holds. `hold: "true"` from some future
  -- caller that stringifies its JSON holds rather than silently publishing.
  --
  -- Note that `->> 'hold'` would NOT express this: it renders JSON `true` and
  -- JSON `"true"` both as the text 'true', so it cannot tell a real boolean
  -- from a string and cannot distinguish an absent key from a null one either.
  -- The comparison is made on the jsonb value for that reason.
  IF NEW.metadata IS NULL
     OR NEW.metadata->'moderationGate'->'hold' IS NULL
     OR NEW.metadata->'moderationGate'->'hold' = 'false'::jsonb
     OR NEW.metadata->'moderationGate'->'hold' = 'null'::jsonb THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.moderation_subject_state (
    subject_type, subject_id, origin_architecture, verse_type,
    owner_user_id, owner_subaccount_id,
    visibility_state, decision_state, reason_codes, metadata
  ) VALUES (
    'post', NEW.id::text,
    CASE WHEN NEW.verse_type IS NULL THEN 'main' ELSE 'verse' END,
    NEW.verse_type, NEW.user_id, NEW.verse_subaccount_id,
    'soft_hidden', 'pending_review',
    COALESCE(NEW.metadata->'moderationGate'->'reasonCodes', '[]'::jsonb),
    jsonb_build_object('publicationGate', NEW.metadata->'moderationGate')
  )
  -- A state row that already exists was written by something with more
  -- authority than an insert trigger — a moderator, or a replayed operation
  -- whose verdict is already recorded. Never overwrite it.
  ON CONFLICT (subject_type, subject_id) DO NOTHING;

  RETURN NULL;
END
$function$;

COMMENT ON FUNCTION public.rora_post_publication_hold_v1() IS
  'Materialises a pre-insert publication-gate decision in the same transaction as the post, so a held post is never briefly visible (Phase 7.5). Posts with no metadata.moderationGate block are untouched.';

DROP TRIGGER IF EXISTS rora_posts_publication_hold ON public.rora_posts;
CREATE TRIGGER rora_posts_publication_hold
  AFTER INSERT ON public.rora_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.rora_post_publication_hold_v1();

COMMIT;
