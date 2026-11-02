-- PLATFORM-SWEEP 27 (release 2.2.2; R222-READER-RESOURCE-STAGE, android #1709; contract
-- reader-work-file-stage-2026-11-01.1): a Reader work file staged on pick is consumed by exactly ONE work,
-- atomically with that work's write, and is never an ordinary reference while it is a stage.
--
-- What a stage is (API, verseResourceService.stageReaderWorkFile): a verse_resources row of the managed
-- authority 'reader.work_file' with metadata.bindingStatus = 'staged' and metadata.stage = {kind:
-- 'reader_work_file', operationId, expiresAt}; PRIVATE storage, visibility 'owner_only', listed nowhere,
-- refused by every generic Resource route. It went through today's Publish-path checks at pick (L1 at the
-- storage stage, CS-1 PDF parts, the Resource admission).
--
-- Why a database rule: the API reads the stage before the work write, but two writes can both read it as
-- staged. The consuming write names its stages in metadata.reader.stageClaims (server-owned; the client cannot
-- set it). For every claim a write ADDS (all claims on INSERT; NEW minus OLD on UPDATE), this trigger locks the
-- stage row and, only if it is still a stage of the same account in the same Verse, active, and clean or still
-- in its first check (moderation 'removed' with mediaAdmission.state 'pending'), promotes it to an ordinary
-- library Resource in the SAME transaction: authority and bindingStatus are removed, visibility becomes the
-- work's mapped visibility (public -> public, private/owner_only -> owner_only, anything else -> members: the
-- mapping the client used for the upload-at-Publish path), and metadata.stage records consumedBy/consumedAt.
-- A second write claiming the same stage waits on the row lock and is refused ('reader_work_file_stage_used')
-- once the first commits; if the first rolls back, the second consumes it. A stage claimed but not referenced,
-- discarded, expired-and-swept, of another account or Verse, or refused is 'reader_work_file_stage_unavailable'.
-- Any OTHER reference (Reader, Collection Atlas or Discovery Loop resourceIds / coverResourceId) to a row that is
-- still a stage is 'reader_work_file_stage_unclaimed'. Every refusal aborts the whole write: nothing of it lands.
-- The admission is not touched: a stage consumed while still being checked stays held (served to nobody but its
-- uploader) until its own admission releases it.
--
-- Scope: rora_posts only (the table Reader works live in), AFTER INSERT OR UPDATE OF metadata. Rows without
-- recipe resource references return at once. No other table, function or finalizer changes; migration 26's
-- composer-stage rule is independent.
-- Objects: function public.reader_work_file_stage_consume_v1() (SECURITY DEFINER, pinned search_path, no EXECUTE
-- for any API role); trigger reader_work_file_stage_consume on rora_posts. No table, no column, no backfill
-- (no stage exists before the 2.2.2 API). Compatible with the R2.2.1 API (it never writes stageClaims and no stage
-- rows exist): inert until the 2.2.2 API stages a file.
-- Locks: SHARE ROW EXCLUSIVE on rora_posts and verse_resources while the trigger is created (lock_timeout 5s).
-- Sensitivity: SENSITIVE (a trigger on an existing write-path table that updates another existing table's rows
-- through a definer function). Pre-approved (owner #289). Applied only by the owner's 2.2.2 grant, before the API.
-- Retention: no new data class; a consumed stage is an ordinary library Resource (today's retention); an
-- unconsumed stage is removed by its owner, by the API's sweep of that owner's expired stages, or with the account.
-- Rollback (lock-first): PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.rollback.sql.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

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

  -- 1. Each claim this write adds consumes one stage, in a stable order (no lock-order deadlock between writes).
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

  -- 2. No other reference may be a row that is still a stage (the claims above are no longer stages).
  IF EXISTS (
    SELECT 1 FROM public.verse_resources r
     WHERE r.id = ANY (ARRAY(SELECT x::uuid FROM unnest(refs) AS x WHERE x ~ uuid_re))
       AND r.metadata @> '{"authority": "reader.work_file", "bindingStatus": "staged"}'::jsonb
  ) THEN
    RAISE EXCEPTION 'reader_work_file_stage_unclaimed' USING ERRCODE = 'P0001', HINT = 'An unpublished work file is not a reference.';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_consume_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_consume_v1() FROM anon, authenticated, service_role;
COMMENT ON FUNCTION public.reader_work_file_stage_consume_v1() IS
  'R222-READER-RESOURCE-STAGE: one work consumes a Reader work-file stage, atomically with the work write (migration 27).';

LOCK TABLE public.rora_posts, public.verse_resources IN SHARE ROW EXCLUSIVE MODE;
CREATE TRIGGER reader_work_file_stage_consume AFTER INSERT OR UPDATE OF metadata ON public.rora_posts
  FOR EACH ROW EXECUTE FUNCTION public.reader_work_file_stage_consume_v1();
COMMIT;
