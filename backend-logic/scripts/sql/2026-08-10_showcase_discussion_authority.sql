-- Showcase discussion adapter over the canonical rora_comments store.
--
-- This is NOT a second comments system. It adds exactly one SECURITY DEFINER
-- write function so a Showcase comment is inserted in the same transaction that
-- re-derives:
--
--   · the actor's ACTIVE Verse membership and its Verse-scoped subaccount;
--   · the target row being a Showcase Work in THIS Verse;
--   · that Work's visibility being readable by this actor (owner sees all;
--     an active member sees public/followers/members; nothing else);
--   · the two-level nesting bound (a reply may not itself be replied to);
--   · the canonical comment_count on the Work.
--
-- There is deliberately NO per-Work "discussion enabled" flag: eligibility is
-- the Work's own visibility, so every existing Work has a valid empty thread and
-- no backfill is required.
--
-- Author and test only in this workstream. Do NOT apply to a shared database.

BEGIN;

CREATE OR REPLACE FUNCTION public.create_showcase_comment_v1(
  p_verse_id bigint,
  p_work_id bigint,
  p_actor_user_id bigint,
  p_text text,
  p_parent_comment_id bigint DEFAULT NULL
)
RETURNS public.rora_comments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_membership public.verse_memberships%ROWTYPE;
  v_verse public.verses%ROWTYPE;
  v_post public.rora_posts%ROWTYPE;
  v_parent public.rora_comments%ROWTYPE;
  v_comment public.rora_comments%ROWTYPE;
  v_visibility text;
  v_is_owner boolean;
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0 OR p_work_id IS NULL OR p_work_id <= 0
     OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     -- NB: bare btrim() strips only SPACES, so a comment of newlines/tabs would
     -- otherwise pass as non-empty. The explicit character set is the whole
     -- ASCII whitespace run, matching what the service layer trims in JS.
     OR COALESCE(length(btrim(p_text, E' \t\n\r\f\v')), 0) = 0
     OR length(p_text) > 2000
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid Showcase comment';
  END IF;

  -- `verses` keys on verse_id, not id.
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;
  v_is_owner := (v_verse.owner_user_id = p_actor_user_id);

  -- The Showcase recipe must actually be the active recipe for this Verse, or a
  -- Work-shaped row in some other archetype could be commented on.
  PERFORM 1 FROM public.verse_recipe_instances
   WHERE verse_id = p_verse_id AND status = 'active'
     AND archetype_key = 'gallery_showcase' AND recipe_key = 'showcase_wall';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;

  -- An active membership carrying a live Verse-scoped subaccount is the ONLY
  -- identity a Showcase comment may be written under.
  SELECT * INTO v_membership FROM public.verse_memberships
   WHERE verse_id = p_verse_id AND user_id = p_actor_user_id
     AND status = 'active' AND subaccount_id IS NOT NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;
  PERFORM 1 FROM public.verse_sub_accounts
   WHERE id = v_membership.subaccount_id AND user_id = p_actor_user_id
     AND verse_id = p_verse_id AND deactivated_at IS NULL AND purged_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;

  -- The Verse predicate shares the lookup, so a guessed cross-Verse work id is
  -- indistinguishable from a missing one.
  SELECT * INTO v_post FROM public.rora_posts
   WHERE id = p_work_id AND verse_id = p_verse_id::text
     AND metadata->'showcase'->>'kind' = 'work'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;

  -- Read authority for the Work IS comment authority for its thread.
  v_visibility := lower(COALESCE(v_post.visibility, 'public'));
  IF NOT v_is_owner AND v_visibility NOT IN ('public', 'followers', 'members') THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Showcase work not found';
  END IF;

  IF p_parent_comment_id IS NOT NULL THEN
    SELECT * INTO v_parent FROM public.rora_comments
     WHERE id = p_parent_comment_id AND post_id = p_work_id;
    IF NOT FOUND OR v_parent.parent_comment_id IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid Showcase reply target';
    END IF;
  END IF;

  INSERT INTO public.rora_comments(post_id, parent_comment_id, user_id, text, verse_subaccount_id)
  VALUES (p_work_id, p_parent_comment_id, p_actor_user_id,
          btrim(p_text, E' \t\n\r\f\v'), v_membership.subaccount_id)
  RETURNING * INTO v_comment;

  IF p_parent_comment_id IS NULL THEN
    UPDATE public.rora_posts SET comment_count = COALESCE(comment_count, 0) + 1 WHERE id = p_work_id;
  END IF;

  RETURN v_comment;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_showcase_comment_v1(bigint,bigint,bigint,text,bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_showcase_comment_v1(bigint,bigint,bigint,text,bigint) TO service_role;
COMMENT ON FUNCTION public.create_showcase_comment_v1(bigint,bigint,bigint,text,bigint)
  IS 'Showcase semantic comment adapter over rora_comments: exact Verse identity, Work-visibility gate, bounded nesting.';

NOTIFY pgrst, 'reload schema';
COMMIT;
