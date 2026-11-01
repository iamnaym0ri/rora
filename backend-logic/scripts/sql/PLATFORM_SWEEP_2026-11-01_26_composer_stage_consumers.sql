-- PLATFORM-SWEEP 26 (release 2.2.2; iMac review R1 / PS-FUNC-API-728; contract composer-stage-2026-11-01.2):
-- a composer stage (PS-FUNC-API-066: a file a Verse post, Main post or native room composer staged on attach)
-- has exactly ONE consuming parent, decided atomically with the parent's insert.
--
-- Why: the API refuses a 'published' stage when Create/Send resolves it, but that is a read. Two creates can both
-- resolve the same 'stored' stage before either inserts; finalize_media_upload_reference_v1 publishes it for the
-- first and lets the second through ('published' -> CONTINUE), so two posts or messages would share one object.
-- The shared finalizer is NOT changed (legacy parents keep their behaviour). This adds a separate, narrow rule:
-- the first parent row that references a composer stage records itself as its consumer under a primary key; any
-- other parent that references the same stage is refused ('media_upload_already_used') in its own transaction,
-- so nothing of it is written. A concurrent second insert waits on the first's key and is refused once the first
-- commits; if the first rolls back, the second becomes the consumer. The same parent (an edit) passes.
--
-- Scope: only stages whose intended_use is a composer intent ('verse_post-media-v1:', 'main_post-media-v1:',
-- 'verse_room-media-v1:', written by shared/composerStagedMedia.js); only rora_posts and verse_chat_messages,
-- the two parent tables those kinds publish to. Multipart uploads, forwards (a server copy is a new object) and
-- every other parent are unaffected.
--
-- Objects: table public.composer_stage_consumers (RLS on, no API role privilege; cascades with its stage);
-- function public.composer_stage_single_parent_v1() (SECURITY DEFINER, pinned search_path, no EXECUTE for any API
-- role); triggers composer_stage_single_parent (AFTER INSERT OR UPDATE, row) on rora_posts and verse_chat_messages.
-- Locks: SHARE ROW EXCLUSIVE on the two parent tables while the triggers are created (lock_timeout 5s). No
-- backfill: stages consumed before 26 keep their single parent by the API's published-stage refusal; a stage staged
-- before 26 and consumed after it is recorded at that consumption.
-- Sensitivity: SENSITIVE (a trigger on two existing write-path tables). Pre-approved (owner #289).
-- Rollback (data-preserving, lock-first): PLATFORM_SWEEP_2026-11-01_26_composer_stage_consumers.rollback.sql.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.composer_stage_consumers (
  stage_id uuid PRIMARY KEY REFERENCES public.media_upload_stages(id) ON DELETE CASCADE,
  parent_table text NOT NULL CONSTRAINT composer_stage_consumers_parent_table_check CHECK (parent_table IN ('rora_posts', 'verse_chat_messages')),
  parent_id text NOT NULL CONSTRAINT composer_stage_consumers_parent_id_check CHECK (length(parent_id) BETWEEN 1 AND 64),
  consumed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.composer_stage_consumers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.composer_stage_consumers FROM PUBLIC;
REVOKE ALL ON public.composer_stage_consumers FROM anon, authenticated, service_role;
COMMENT ON TABLE public.composer_stage_consumers IS
  'PS-FUNC-API-728: the one parent row that consumed a composer stage (written only by composer_stage_single_parent_v1).';

CREATE FUNCTION public.composer_stage_single_parent_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  r jsonb;
  prior jsonb;
  s record;
  me text := TG_TABLE_NAME || ':' || NEW.id::text;
  holder text;
BEGIN
  IF TG_OP = 'UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME, to_jsonb(OLD), to_jsonb(NEW)) THEN RETURN NULL; END IF;
  r := public.media_reference_row_v1(TG_TABLE_NAME, to_jsonb(NEW));
  IF NOT coalesce((r ->> 'active')::boolean, false) THEN RETURN NULL; END IF;
  -- An update that keeps the row's media references (and was already active) consumes nothing new.
  IF TG_OP = 'UPDATE' THEN
    prior := public.media_reference_row_v1(TG_TABLE_NAME, to_jsonb(OLD));
    IF coalesce((prior ->> 'active')::boolean, false) AND (prior -> 'media') IS NOT DISTINCT FROM (r -> 'media') THEN RETURN NULL; END IF;
  END IF;
  FOR s IN
    SELECT DISTINCT st.id FROM public.media_reference_keys_v1(r -> 'media') k
      JOIN public.media_upload_stages st USING (bucket, object_key)
     WHERE st.intended_use ~ '^(verse_post|main_post|verse_room)-media-v1:[a-f0-9]{64}:'
     ORDER BY st.id
  LOOP
    INSERT INTO public.composer_stage_consumers (stage_id, parent_table, parent_id)
      VALUES (s.id, TG_TABLE_NAME, NEW.id::text)
      ON CONFLICT (stage_id) DO NOTHING;
    SELECT c.parent_table || ':' || c.parent_id INTO holder FROM public.composer_stage_consumers c WHERE c.stage_id = s.id;
    IF holder IS DISTINCT FROM me THEN
      RAISE EXCEPTION 'media_upload_already_used' USING ERRCODE = 'P0001', HINT = 'A staged upload belongs to one post or message. Stage the file again.';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.composer_stage_single_parent_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.composer_stage_single_parent_v1() FROM anon, authenticated, service_role;

LOCK TABLE public.rora_posts, public.verse_chat_messages IN SHARE ROW EXCLUSIVE MODE;
CREATE TRIGGER composer_stage_single_parent AFTER INSERT OR UPDATE ON public.rora_posts
  FOR EACH ROW EXECUTE FUNCTION public.composer_stage_single_parent_v1();
CREATE TRIGGER composer_stage_single_parent AFTER INSERT OR UPDATE ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.composer_stage_single_parent_v1();

COMMIT;
