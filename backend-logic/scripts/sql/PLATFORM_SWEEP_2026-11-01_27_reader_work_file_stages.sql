-- PLATFORM-SWEEP 27 (release 2.2.2; R222-READER-RESOURCE-STAGE, android #1709; contract
-- reader-work-file-stage-2026-11-01.2): a Reader work file staged on pick is consumed by exactly ONE work,
-- atomically with that work's write, is never an ordinary reference while it is a stage, and a work published
-- with files still being checked is shown to nobody but its author until EVERY claimed file clears (iMac
-- review of 79172fd4, R1 / PS-FUNC-API-729).
--
-- What a stage is (API, verseResourceService.stageReaderWorkFile): a verse_resources row of the managed
-- authority 'reader.work_file' with metadata.bindingStatus = 'staged' and metadata.stage = {kind:
-- 'reader_work_file', operationId, expiresAt}; PRIVATE storage, visibility 'owner_only', listed nowhere,
-- refused by every generic Resource route. It went through today's Publish-path checks at pick (L1 at the
-- storage stage, CS-1 PDF parts, the Resource admission).
--
-- 1. Consumption (unchanged from .1). The consuming write names its stages in metadata.reader.stageClaims
--    (server-owned). For every claim a write ADDS, the stage row is locked and, only if it is still a stage of
--    the same account in the same Verse, active, and clean or still in its first check, promoted to an
--    ordinary library Resource in the SAME transaction (authority and bindingStatus removed, visibility from
--    the work, metadata.stage.consumedBy). A second claimer waits and is refused ('reader_work_file_stage_used');
--    an unclaimed reference to a stage is 'reader_work_file_stage_unclaimed'. Every refusal aborts the write.
-- 2. The parent follows its files (729). When the API publishes a work while a claimed file is still being
--    checked, its gate block holds the work (holdReason 'awaiting_attached_file'; the insert trigger
--    rora_posts_publication_hold materialises it: soft_hidden / pending_review, the author's own post, nobody
--    else's). reader_work_file_parent_v1 decides such a work from the verdicts of the files it claims and
--    still references (the latest media_admissions row of each, or a clean row):
--      - any file refused, failed, cancelled or gone: the work is removed (removed / actioned, reason code
--        attached_file_refused; the author sees the generic removal notice, others nothing), whatever its
--        state, unless already removed; a system moderation_events row records it;
--      - every file released, and the hold is still exactly the files hold (no reason codes, no person, no
--        other hold): the work is released (visible / clean) and a system 'cleared' event is recorded;
--      - otherwise it stays held. A hold for any other reason (text for a person, a later edit) is never
--        released here: a person decides it.
--    It runs (a) at the end of every work write that carries claims (after the hold row exists: the trigger
--    is named rora_posts_reader_work_files so it fires after rora_posts_publication_hold), and (b) after
--    every decided admission of a Resource that a work consumed (trigger reader_work_file_verdict on
--    media_admissions). Both lock the stage row first and the post's state row second, so a verdict racing a
--    Publish is always seen by one of them. Deciding the parent never fails the write or the verdict that
--    triggered it: an error leaves the work held (fail closed) and raises a WARNING.
-- 2c. No other path may publish it first (iMac review of e9bbc8a4/3a0ffaad, the rest of 729). A BEFORE UPDATE
--    guard on moderation_subject_state (reader_work_file_release_guard_v1) refuses ANY write that makes a post
--    readable by other people (visible, and not pending_review) while a file the post claims and still references
--    has not cleared (latest admission released, or a clean row). It covers every release and restore path at
--    once: the reviewed Clear / restore / overturn (decide_reviewed_post_v1), the portal's guarded decisions, the
--    worker's media release, appeals, and this migration's own release (which only runs when every file cleared,
--    so it passes). It refuses with SQLSTATE RMS01 (message reader_work_file_release_required), the code the
--    existing admission guard uses, so every caller already surfaces a typed 409 "held for media review". A
--    person's authority is unchanged once the files have cleared; a refused file still removes the work (2).
--    Serialised with verdicts on the post's state row: the guard runs while the write holds that row, and a
--    verdict decides the parent only after taking the same row (a release is final, so a cleared file cannot
--    become undecided again). It takes no further lock (no lock-order inversion with a verdict).
-- 3. Re-application after a rollback (see the rollback file): reopens staging and restores the fenced stages
--    to their Verse (rows the rollback moved out of every Verse; nothing else).
--
-- Scope: rora_posts (AFTER INSERT OR UPDATE OF metadata), media_admissions (AFTER INSERT OR UPDATE OF state,
-- verse_resource subjects with a decided state only), moderation_subject_state (BEFORE UPDATE, posts that become
-- readable only). No table, no column, no backfill (no stage exists before
-- the 2.2.2 API). Compatible with the R2.2.1 API (it never writes stageClaims or the files hold): inert.
-- Objects: functions reader_work_file_stage_consume_v1(), reader_work_file_parent_v1(bigint),
-- reader_work_file_settle_v1(bigint), reader_work_file_verdict_v1(), reader_work_file_waiting_v1(bigint),
-- reader_work_file_release_guard_v1() (all SECURITY DEFINER, pinned search_path, no EXECUTE for any API role);
-- triggers rora_posts_reader_work_files on rora_posts, reader_work_file_verdict on media_admissions and
-- reader_work_file_release_guard on moderation_subject_state.
-- Locks: SHARE ROW EXCLUSIVE on rora_posts, verse_resources, media_admissions and moderation_subject_state while
-- the triggers are created (lock_timeout 5s).
-- Sensitivity: SENSITIVE (triggers on three existing write-path tables: the admission ledger and the moderation
-- state among them; definer functions update verse_resources and moderation_subject_state, and a guard can refuse
-- a moderator's release while a claimed file is undecided). Pre-approved (owner #289).
-- Applied only by the owner's 2.2.2 grant, before the API.
-- Retention: no new data class. Rollback (lock-first, data-preserving): ..._27_reader_work_file_stages.rollback.sql.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.rora_posts, public.verse_resources, public.media_admissions, public.moderation_subject_state IN SHARE ROW EXCLUSIVE MODE;

-- 3. A re-application after the rollback: reopen staging, then put every fenced stage back in its Verse.
DROP TRIGGER IF EXISTS reader_work_file_stage_closed ON public.verse_resources;
DROP FUNCTION IF EXISTS public.reader_work_file_stage_closed_v1();
-- (the release guard the rollback kept is recreated below)
DROP TRIGGER IF EXISTS reader_work_file_release_guard ON public.moderation_subject_state;
DROP FUNCTION IF EXISTS public.reader_work_file_release_guard_v1();
DROP FUNCTION IF EXISTS public.reader_work_file_waiting_v1(bigint);
UPDATE public.verse_resources r
   SET verse_id = (r.metadata -> 'stageFence' ->> 'verseId')::bigint,
       metadata = r.metadata - 'stageFence',
       updated_at = clock_timestamp()
 WHERE r.verse_id < 0
   AND r.metadata @> '{"authority": "reader.work_file"}'::jsonb
   AND (r.metadata -> 'stageFence' ->> 'verseId') ~ '^[1-9][0-9]{0,17}$'
   AND (r.metadata -> 'stageFence' ->> 'verseId')::bigint = -r.verse_id
   AND NOT coalesce(public.account_is_hidden(r.created_by_user_id), false);

-- 2. The parent's decision from its files' verdicts.
CREATE FUNCTION public.reader_work_file_parent_v1(p_post_id bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  p record;
  st record;
  refs text[];
  files text[];
  f text;
  r record;
  verdict text;
  released integer := 0;
  refused text[] := ARRAY[]::text[];
  files_hold boolean;
BEGIN
  SELECT id, metadata INTO p FROM public.rora_posts WHERE id = p_post_id;
  IF NOT FOUND OR jsonb_typeof(p.metadata -> 'reader' -> 'stageClaims') IS DISTINCT FROM 'array' THEN RETURN 'none'; END IF;
  refs := ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(p.metadata -> 'reader' -> 'resourceIds') = 'array' THEN p.metadata -> 'reader' -> 'resourceIds' ELSE '[]'::jsonb END) AS x);
  -- The files this work claimed AND still references.
  -- (An edit that dropped a file no longer waits for it; with none left, a files-only hold is released.)
  files := ARRAY(SELECT DISTINCT lower(btrim(x)) FROM jsonb_array_elements_text(p.metadata -> 'reader' -> 'stageClaims') AS x
                  WHERE lower(btrim(x)) ~ uuid_re AND lower(btrim(x)) = ANY (refs) ORDER BY 1);
  SELECT s.id, s.visibility_state, s.decision_state, s.actioned_by, s.reason_codes, s.metadata
    INTO st FROM public.moderation_subject_state s WHERE s.subject_type = 'post' AND s.subject_id = p_post_id::text FOR UPDATE;
  IF NOT FOUND THEN RETURN 'none'; END IF;  -- never held: nothing to decide
  FOREACH f IN ARRAY files LOOP
    SELECT res.moderation_status INTO r FROM public.verse_resources res WHERE res.id = f::uuid;
    IF NOT FOUND THEN
      refused := refused || f;               -- the file is gone: the work can't be shown as published with it
      CONTINUE;
    END IF;
    SELECT a.state INTO verdict FROM public.media_admissions a
     WHERE a.subject_type = 'verse_resource' AND a.subject_id = f
     ORDER BY a.admitted_at DESC, a.updated_at DESC LIMIT 1;
    IF r.moderation_status = 'clean' OR verdict = 'released' THEN
      released := released + 1;
    ELSIF verdict IN ('refused', 'failed', 'cancelled') THEN
      refused := refused || f;
    END IF;                                  -- otherwise still being checked
  END LOOP;

  IF cardinality(refused) > 0 THEN
    IF st.visibility_state IS DISTINCT FROM 'removed' THEN
      UPDATE public.moderation_subject_state
         SET visibility_state = 'removed',
             decision_state = 'actioned',
             reason_codes = (SELECT coalesce(jsonb_agg(DISTINCT c), '[]'::jsonb) FROM jsonb_array_elements(
                               CASE WHEN jsonb_typeof(st.reason_codes) = 'array' THEN st.reason_codes ELSE '[]'::jsonb END
                               || '["attached_file_refused"]'::jsonb) AS c),
             metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('readerWorkFiles',
               jsonb_build_object('decision', 'removed', 'refused', to_jsonb(refused), 'decidedAt', to_jsonb(clock_timestamp()))),
             updated_at = now()
       WHERE id = st.id;
      INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes, created_at)
      VALUES ('post', p_post_id::text, 'auto_removed', 'system', NULL,
              jsonb_build_object('visibility_state', st.visibility_state, 'decision_state', st.decision_state),
              '{"visibility_state": "removed", "decision_state": "actioned"}'::jsonb, '["attached_file_refused"]'::jsonb, now());
    END IF;
    RETURN 'removed';
  END IF;

  files_hold := coalesce(
        st.visibility_state = 'soft_hidden' AND st.decision_state = 'pending_review' AND st.actioned_by IS NULL
    AND st.metadata -> 'publicationGate' -> 'hold' = 'true'::jsonb
    AND st.metadata -> 'publicationGate' ->> 'holdReason' = 'awaiting_attached_file'
    AND coalesce(st.metadata -> 'publicationGate' -> 'reasonCodes', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb)
    AND coalesce(st.reason_codes, '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb)
    -- a later edit that the gate held (edit-hold trigger) waits for a person, never for the files alone
    AND NOT coalesce(st.metadata ? 'editHeldAt', false),
    false);
  IF released = cardinality(files) AND files_hold THEN
    UPDATE public.moderation_subject_state
       SET visibility_state = 'visible',
           decision_state = 'clean',
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('readerWorkFiles',
             jsonb_build_object('decision', 'released', 'decidedAt', to_jsonb(clock_timestamp()))),
           updated_at = now()
     WHERE id = st.id;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes, created_at)
    VALUES ('post', p_post_id::text, 'cleared', 'system', NULL,
            '{"visibility_state": "soft_hidden", "decision_state": "pending_review"}'::jsonb,
            '{"visibility_state": "visible", "decision_state": "clean"}'::jsonb, '[]'::jsonb, now());
    RETURN 'released';
  END IF;
  RETURN 'held';
END $$;

-- Never fails its caller: an error leaves the work as it is (held works stay held) and is raised as a WARNING.
CREATE FUNCTION public.reader_work_file_settle_v1(p_post_id bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  RETURN public.reader_work_file_parent_v1(p_post_id);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'reader_work_file_settle_unavailable post % (%)', p_post_id, SQLSTATE;
  RETURN 'unavailable';
END $$;

-- 1. Consumption, then the parent's decision.
CREATE FUNCTION public.reader_work_file_stage_consume_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  refs text[] := ARRAY[]::text[];
  claims text[] := ARRAY[]::text[];
  old_claims text[] := ARRAY[]::text[];
  recipe text;
  claim text;
  s record;
  is_stage boolean;
  usable boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.metadata IS NOT DISTINCT FROM OLD.metadata THEN RETURN NULL; END IF;
  IF jsonb_typeof(NEW.metadata) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
  -- Every Resource this row references through a recipe.
  FOREACH recipe IN ARRAY ARRAY['reader', 'collectionAtlas', 'discoveryLoop'] LOOP
    IF jsonb_typeof(NEW.metadata -> recipe -> 'resourceIds') = 'array' THEN
      refs := refs || ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(NEW.metadata -> recipe -> 'resourceIds') AS x);
    END IF;
    IF jsonb_typeof(NEW.metadata -> recipe -> 'coverResourceId') = 'string' THEN
      refs := refs || lower(btrim(NEW.metadata -> recipe ->> 'coverResourceId'));
    END IF;
  END LOOP;
  IF jsonb_typeof(NEW.metadata -> 'reader' -> 'stageClaims') = 'array' THEN
    claims := ARRAY(SELECT DISTINCT lower(btrim(x)) FROM jsonb_array_elements_text(NEW.metadata -> 'reader' -> 'stageClaims') AS x ORDER BY 1);
  END IF;
  IF TG_OP = 'UPDATE' AND jsonb_typeof(OLD.metadata -> 'reader' -> 'stageClaims') = 'array' THEN
    old_claims := ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(OLD.metadata -> 'reader' -> 'stageClaims') AS x);
  END IF;
  IF cardinality(refs) = 0 AND cardinality(claims) = 0 THEN RETURN NULL; END IF;

  -- Each claim this write adds consumes one stage, in a stable order (no lock-order deadlock between writes).
  FOREACH claim IN ARRAY claims LOOP
    CONTINUE WHEN coalesce(claim = ANY (old_claims), false);
    -- NULL-safe: a null or malformed claim, or one the row does not reference, is refused (never passes).
    IF claim IS NULL OR claim !~ uuid_re OR NOT coalesce(claim = ANY (refs), false) THEN
      RAISE EXCEPTION 'reader_work_file_stage_unavailable' USING ERRCODE = 'P0001', HINT = 'A claimed work file must be a referenced stage.';
    END IF;
    SELECT r.id, r.verse_id, r.created_by_user_id, r.status, r.moderation_status, r.metadata
      INTO s FROM public.verse_resources r WHERE r.id = claim::uuid FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'reader_work_file_stage_unavailable' USING ERRCODE = 'P0001', HINT = 'Add the file again.';
    END IF;
    is_stage := coalesce(s.metadata ->> 'authority' = 'reader.work_file' AND s.metadata ->> 'bindingStatus' = 'staged', false);
    IF is_stage THEN
      usable := coalesce(
        s.verse_id::text = NEW.verse_id
        AND s.created_by_user_id = NEW.user_id::bigint
        AND s.status = 'active'
        AND (s.moderation_status = 'clean'
             OR (s.moderation_status = 'removed' AND s.metadata -> 'mediaAdmission' ->> 'state' = 'pending')),
        false);
      IF NOT usable THEN
        RAISE EXCEPTION 'reader_work_file_stage_unavailable' USING ERRCODE = 'P0001', HINT = 'Add the file again.';
      END IF;
      UPDATE public.verse_resources
         SET visibility = CASE NEW.visibility WHEN 'public' THEN 'public' WHEN 'private' THEN 'owner_only'
                                              WHEN 'owner_only' THEN 'owner_only' ELSE 'members' END,
             metadata = (metadata - 'authority' - 'bindingStatus')
               || jsonb_build_object('stage', coalesce(metadata -> 'stage', '{}'::jsonb)
                    || jsonb_build_object('consumedBy', NEW.id::text, 'consumedAt', to_jsonb(clock_timestamp()))),
             updated_at = clock_timestamp()
       WHERE id = s.id;
    ELSIF s.metadata -> 'stage' ->> 'consumedBy' IS NOT NULL THEN
      -- Already promoted: by this row (nothing to do) or by another work (refused).
      IF s.metadata -> 'stage' ->> 'consumedBy' IS DISTINCT FROM NEW.id::text THEN
        RAISE EXCEPTION 'reader_work_file_stage_used' USING ERRCODE = 'P0001', HINT = 'A staged work file belongs to one work. Add the file again.';
      END IF;
    ELSE
      RAISE EXCEPTION 'reader_work_file_stage_unavailable' USING ERRCODE = 'P0001', HINT = 'Add the file again.';
    END IF;
  END LOOP;

  -- No other reference may be a row that is still a stage (the claims above are no longer stages).
  IF EXISTS (
    SELECT 1 FROM public.verse_resources r
     WHERE r.id = ANY (ARRAY(SELECT x::uuid FROM unnest(refs) AS x WHERE x ~ uuid_re))
       AND r.metadata @> '{"authority": "reader.work_file", "bindingStatus": "staged"}'::jsonb
  ) THEN
    RAISE EXCEPTION 'reader_work_file_stage_unclaimed' USING ERRCODE = 'P0001', HINT = 'An unpublished work file is not a reference.';
  END IF;

  -- The parent follows its files: a verdict that landed while this write ran is applied here.
  IF cardinality(claims) > 0 THEN PERFORM public.reader_work_file_settle_v1(NEW.id); END IF;
  RETURN NULL;
END $$;

-- 2b. A decided admission of a consumed work file decides its work.
CREATE FUNCTION public.reader_work_file_verdict_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  work text;
BEGIN
  IF NEW.subject_type IS DISTINCT FROM 'verse_resource'
     OR NEW.state NOT IN ('released', 'refused', 'failed', 'cancelled')
     OR (TG_OP = 'UPDATE' AND OLD.state IS NOT DISTINCT FROM NEW.state)
     OR NEW.subject_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  BEGIN
    -- The stage row first (a concurrent Publish holds it while it claims), then its work.
    SELECT r.metadata -> 'stage' ->> 'consumedBy' INTO work FROM public.verse_resources r WHERE r.id = NEW.subject_id::uuid FOR UPDATE;
    IF work ~ '^[1-9][0-9]{0,18}$' THEN PERFORM public.reader_work_file_settle_v1(work::bigint); END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'reader_work_file_verdict_unavailable resource % (%)', NEW.subject_id, SQLSTATE;
  END;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.reader_work_file_parent_v1(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_parent_v1(bigint) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reader_work_file_settle_v1(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_settle_v1(bigint) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_consume_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_consume_v1() FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reader_work_file_verdict_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_verdict_v1() FROM anon, authenticated, service_role;
-- 2c. The files this post claims and still references that have not cleared (none = may become readable).
CREATE FUNCTION public.reader_work_file_waiting_v1(p_post_id bigint) RETURNS text[]
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  meta jsonb;
  refs text[];
  f text;
  r record;
  verdict text;
  waiting text[] := ARRAY[]::text[];
BEGIN
  SELECT p.metadata INTO meta FROM public.rora_posts p WHERE p.id = p_post_id;
  IF NOT FOUND OR jsonb_typeof(meta -> 'reader' -> 'stageClaims') IS DISTINCT FROM 'array' THEN RETURN waiting; END IF;
  refs := ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(meta -> 'reader' -> 'resourceIds') = 'array' THEN meta -> 'reader' -> 'resourceIds' ELSE '[]'::jsonb END) AS x);
  FOR f IN SELECT DISTINCT lower(btrim(x)) FROM jsonb_array_elements_text(meta -> 'reader' -> 'stageClaims') AS x
            WHERE lower(btrim(x)) ~ uuid_re AND lower(btrim(x)) = ANY (refs) ORDER BY 1 LOOP
    SELECT res.moderation_status INTO r FROM public.verse_resources res WHERE res.id = f::uuid;
    IF NOT FOUND THEN waiting := waiting || f; CONTINUE; END IF;
    SELECT a.state INTO verdict FROM public.media_admissions a
     WHERE a.subject_type = 'verse_resource' AND a.subject_id = f
     ORDER BY a.admitted_at DESC, a.updated_at DESC LIMIT 1;
    IF NOT coalesce(r.moderation_status = 'clean' OR verdict = 'released', false) THEN waiting := waiting || f; END IF;
  END LOOP;
  RETURN waiting;
END $$;

-- 2c. Nobody makes a Reader work readable before every file it claims has cleared.
CREATE FUNCTION public.reader_work_file_release_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  waiting text[];
BEGIN
  IF NEW.subject_type IS DISTINCT FROM 'post' OR NEW.subject_id !~ '^[1-9][0-9]{0,18}$' THEN RETURN NEW; END IF;
  -- Only a write that makes the post readable by others (the read filter: visible and not pending_review).
  IF NOT coalesce(NEW.visibility_state = 'visible' AND NEW.decision_state IS DISTINCT FROM 'pending_review', false) THEN RETURN NEW; END IF;
  IF coalesce(OLD.visibility_state = 'visible' AND OLD.decision_state IS DISTINCT FROM 'pending_review', false) THEN RETURN NEW; END IF;
  waiting := public.reader_work_file_waiting_v1(NEW.subject_id::bigint);
  IF cardinality(waiting) > 0 THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS01', MESSAGE = 'reader_work_file_release_required',
      DETAIL = format('post %s waits for %s attached work file(s)', NEW.subject_id, cardinality(waiting)),
      HINT = 'Decide the attached file in its own media review first; the work follows it.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reader_work_file_waiting_v1(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_waiting_v1(bigint) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.reader_work_file_release_guard_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_release_guard_v1() FROM anon, authenticated, service_role;

COMMENT ON FUNCTION public.reader_work_file_stage_consume_v1() IS
  'R222-READER-RESOURCE-STAGE: one work consumes a Reader work-file stage, atomically with the work write (migration 27).';
COMMENT ON FUNCTION public.reader_work_file_parent_v1(bigint) IS
  'PS-FUNC-API-729: a Reader work held for its files is released when every claimed file clears and removed when one is refused (migration 27).';

CREATE TRIGGER rora_posts_reader_work_files AFTER INSERT OR UPDATE OF metadata ON public.rora_posts
  FOR EACH ROW EXECUTE FUNCTION public.reader_work_file_stage_consume_v1();
CREATE TRIGGER reader_work_file_verdict AFTER INSERT OR UPDATE OF state ON public.media_admissions
  FOR EACH ROW EXECUTE FUNCTION public.reader_work_file_verdict_v1();
CREATE TRIGGER reader_work_file_release_guard BEFORE UPDATE ON public.moderation_subject_state
  FOR EACH ROW EXECUTE FUNCTION public.reader_work_file_release_guard_v1();
COMMIT;
