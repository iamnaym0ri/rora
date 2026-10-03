-- Track B, Phase 8B follow-up (coordinator brief §5.2): the moderator-enforced
-- content classification gets its writer, and an author edit can no longer
-- lower or remove it.
--
-- ─── What already existed ─────────────────────────────────────────────────
--
-- rora_posts.metadata carries two different things (roraArch/contracts/
-- contentEligibility.js):
--   * contentWarning        the AUTHOR's disclosure ("Mark as NSFW"), a boolean;
--   * contentClassification the ENFORCED classification, general | mature |
--                           prohibited. "Only moderation writes it."
-- Every read path (classifyContent: feeds, lists, detail, Main and Verse read
-- rules) and the byte fence (media_content_restrictions, written by
-- mediaArch/mediaRestrictions.js) already honour the stronger of the two. What
-- was missing (round-3 report §3.5.4, round-2 spec D7): nothing could write
-- contentClassification, and nothing stopped a non-moderation writer from
-- dropping it. update_verse_post sets metadata = COALESCE(p_metadata, metadata),
-- and the ordinary Verse edit sends a freshly built metadata object without the
-- key, so the first author edit after a moderator classified a post would have
-- erased the classification and (through the re-fence on update) released the
-- age fence on its bytes.
--
-- ─── What this adds ───────────────────────────────────────────────────────
--
-- 1. guard_enforced_classification_v1, a BEFORE INSERT OR UPDATE OF metadata
--    trigger on rora_posts. Unless the moderation writer below marked the
--    transaction, a write keeps the row's current valid classification exactly
--    (it can be neither lowered, raised nor removed) and an INSERT cannot carry
--    one. This holds for every writer: the Verse update RPC, the typed Reader
--    and Showcase mutations, and anything added later.
-- 2. set_post_content_classification_v1, the single writer. SECURITY DEFINER,
--    EXECUTE for service_role only. In one transaction it checks an active
--    privileged account and its live privileged session, locks the post,
--    refuses a lowering by a `mod` (admin and root may lower: a restore after
--    review must be expressible), writes only the one key with jsonb_set, and
--    appends a moderation_events row ('reviewed', previous/new classification)
--    and a privilege_audit_log row ('content_classified', target 'content').
--    No classification change exists without its audit rows. The audit row is
--    retained under the existing security_accountability rule by the existing
--    assign_audit_retention trigger (30 days, review at 14; owner 2026-09-08).
--    The caller (moderationArch/privilege/contentClassificationService.js)
--    rewrites the post's media_content_restrictions rows from the stored
--    classification right after; both writes enqueue the edge purge through the
--    existing media_authority_change_v2 triggers.
--
-- Production today (read-only, round-2 spec): 0 posts carry
-- contentClassification, so the guard changes no existing row and no write
-- that production makes today. The transaction-local setting
-- rora.enforced_classification_writer can be set only from inside SQL; neither
-- PostgREST nor the backend can reach set_config directly.
--
-- Grants: the writer is EXECUTE for service_role only; the trigger function is
-- not callable. No table, column, index, RLS or existing grant changes.
--
-- Rehearsal: tests/moderatorReview.pgproof.mjs on a fresh clone of the
-- current-schema restore brought to production's state (apply twice, catalog,
-- PostgREST as service_role, behaviour, rollback, re-apply). Receipt:
-- docs/reports/phase8b-followup-moderator-tools-2026-10-03-evidence/.
--
-- Rollback: TRACK_B_2026-10-03_enforced_classification_writer.rollback.sql
-- drops the trigger and both functions. Classifications already written stay in
-- metadata and keep being honoured by every read path and fence.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_enforced_classification_writer.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1. The guard. Ranks are inlined so the trigger never depends on a grant.
CREATE OR REPLACE FUNCTION public.guard_enforced_classification_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE kept text; base jsonb;
BEGIN
 IF current_setting('rora.enforced_classification_writer', true) = 'moderation' THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' AND jsonb_typeof(OLD.metadata) = 'object'
    AND (OLD.metadata->>'contentClassification') IN ('general', 'mature', 'prohibited') THEN
  kept := OLD.metadata->>'contentClassification';
 END IF;
 IF kept IS NULL THEN
  -- Only moderation writes it: a non-moderation write cannot introduce one.
  IF jsonb_typeof(NEW.metadata) = 'object' AND NEW.metadata ? 'contentClassification' THEN
   NEW.metadata := NEW.metadata - 'contentClassification';
  END IF;
 ELSIF NEW.metadata IS NULL OR jsonb_typeof(NEW.metadata) <> 'object'
    OR NEW.metadata->'contentClassification' IS DISTINCT FROM to_jsonb(kept) THEN
  -- A non-moderation write keeps the enforced value exactly.
  base := CASE WHEN jsonb_typeof(NEW.metadata) = 'object' THEN NEW.metadata ELSE '{}'::jsonb END;
  NEW.metadata := base || jsonb_build_object('contentClassification', kept);
 END IF;
 RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.guard_enforced_classification_v1() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS rora_posts_enforced_classification ON public.rora_posts;
CREATE TRIGGER rora_posts_enforced_classification
  BEFORE INSERT OR UPDATE OF metadata ON public.rora_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_enforced_classification_v1();

-- 2. The writer.
CREATE OR REPLACE FUNCTION public.set_post_content_classification_v1(
  p_post_id bigint, p_classification text, p_actor uuid, p_session uuid,
  p_ip_address text DEFAULT NULL, p_reason_codes text[] DEFAULT '{}'::text[], p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE actor_tier text; post rora_posts; previous text; next_rank integer; previous_rank integer; lowered boolean; audit_id uuid;
BEGIN
 next_rank := CASE p_classification WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
 IF next_rank IS NULL THEN RAISE EXCEPTION 'invalid_classification'; END IF;
 SELECT a.tier INTO actor_tier FROM privileged_accounts a
  WHERE a.id = p_actor AND a.status = 'active' AND a.tier IN ('mod', 'admin', 'root');
 IF actor_tier IS NULL THEN RAISE EXCEPTION 'moderator_required'; END IF;
 IF p_session IS NULL OR NOT EXISTS(SELECT 1 FROM privileged_sessions s WHERE s.id = p_session AND s.account_id = p_actor
   AND s.invalidated_at IS NULL AND s.expires_at > clock_timestamp()) THEN
  RAISE EXCEPTION 'moderator_session_required';
 END IF;
 SELECT * INTO post FROM rora_posts WHERE id = p_post_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'post_not_found'; END IF;
 IF jsonb_typeof(post.metadata) = 'object' AND (post.metadata->>'contentClassification') IN ('general', 'mature', 'prohibited') THEN
  previous := post.metadata->>'contentClassification';
 END IF;
 previous_rank := CASE previous WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
 lowered := previous_rank IS NOT NULL AND next_rank < previous_rank;
 IF lowered AND actor_tier = 'mod' THEN RAISE EXCEPTION 'classification_lowering_requires_admin'; END IF;
 IF previous IS NOT DISTINCT FROM p_classification THEN
  -- A repeat (a retried request) changes nothing and records nothing.
  RETURN jsonb_build_object('changed', false, 'previous', previous, 'classification', p_classification, 'lowered', false,
   'post', jsonb_build_object('id', post.id, 'media', post.media, 'metadata', post.metadata));
 END IF;
 PERFORM set_config('rora.enforced_classification_writer', 'moderation', true);
 UPDATE rora_posts
    SET metadata = jsonb_set(CASE WHEN jsonb_typeof(metadata) = 'object' THEN metadata ELSE '{}'::jsonb END,
                             '{contentClassification}', to_jsonb(p_classification))
  WHERE id = p_post_id
 RETURNING * INTO post;
 PERFORM set_config('rora.enforced_classification_writer', '', true);
 INSERT INTO moderation_events(subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state,
   reason_codes, ip_address, session_id)
 VALUES ('post', p_post_id::text, 'reviewed', actor_tier, p_actor::text,
   jsonb_build_object('contentClassification', previous), jsonb_build_object('contentClassification', p_classification),
   to_jsonb(coalesce(p_reason_codes, '{}'::text[])), p_ip_address, p_session::text);
 INSERT INTO privilege_audit_log(actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload,
   ip_address, session_id)
 VALUES ('privileged_account', p_actor, actor_tier, 'content_classified', 'content', 'post:' || p_post_id::text,
   CASE WHEN jsonb_typeof(p_payload) = 'object' THEN p_payload ELSE '{}'::jsonb END
     || jsonb_build_object('subjectType', 'post', 'previousClassification', previous, 'newClassification', p_classification,
          'lowered', lowered),
   p_ip_address, p_session)
 RETURNING id INTO audit_id;
 RETURN jsonb_build_object('changed', true, 'previous', previous, 'classification', p_classification, 'lowered', lowered,
  'auditId', audit_id, 'post', jsonb_build_object('id', post.id, 'media', post.media, 'metadata', post.metadata));
END $function$;
REVOKE ALL ON FUNCTION public.set_post_content_classification_v1(bigint, text, uuid, uuid, text, text[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_post_content_classification_v1(bigint, text, uuid, uuid, text, text[], jsonb) TO service_role;

-- Refuse to commit a half-installed writer.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.rora_posts'::regclass
                 AND tgname = 'rora_posts_enforced_classification' AND tgenabled <> 'D') THEN
    RAISE EXCEPTION 'enforced classification guard is not installed';
  END IF;
  IF has_function_privilege('anon', 'public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'enforced classification writer grants are wrong';
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
