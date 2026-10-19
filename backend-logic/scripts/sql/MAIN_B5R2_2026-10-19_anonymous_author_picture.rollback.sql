-- Rollback of D10 (MAIN_B5R2_2026-10-19_anonymous_author_picture.sql): reverses
-- the three patches exactly (each patched block must occur exactly once), so
-- the slot check, the installer and the media authority are byte-for-byte as
-- before. Anonymous pictures already installed stay in verse_engagement_settings
-- but are no longer viewable by others; remove them with the settings route or
-- roll back D8 (after this rollback). Roll the API back first if the upload
-- route must disappear.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $rollback$
DECLARE
  fn text;
  def text;
  pairs text[][];
  i int;
  hits int;
  patches jsonb := jsonb_build_array(
    jsonb_build_object('fn', 'public.media_safety_slot_target_check_v1(text,text,jsonb,bigint)', 'pairs', jsonb_build_array(
      jsonb_build_array($a$('verse_visual','verses'), $a$, $a$('verse_visual','verses'), ('verse_visual','verse_engagement_settings'), $a$),
      jsonb_build_array($a$'verse_boards','verses','verse_resources','main_message_threads'$a$,
                        $a$'verse_boards','verses','verse_resources','main_message_threads','verse_engagement_settings'$a$),
      jsonb_build_array($a$WHEN 'verses' THEN 'verse_id' ELSE 'id' END$a$,
                        $a$WHEN 'verses' THEN 'verse_id' WHEN 'verse_engagement_settings' THEN 'verse_id' ELSE 'id' END$a$),
      jsonb_build_array($a$    ELSE
      ok := false;$a$, $a$    WHEN 'verse_engagement_settings' THEN
      -- MAIN-B5 C5-2.09.3 (D10): the anonymous author's picture, for the Verse's owner.
      ok := col = 'anonymous_picture' AND jsonb_typeof(v) IN ('string','null')
            AND EXISTS (SELECT 1 FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = p_owner);
    ELSE
      ok := false;$a$))),
    jsonb_build_object('fn', 'public.media_safety_install_slot_v1(media_admissions)', 'pairs', jsonb_build_array(
      jsonb_build_array($a$WHEN 'verses' THEN 'verse_id' ELSE 'id' END$a$,
                        $a$WHEN 'verses' THEN 'verse_id' WHEN 'verse_engagement_settings' THEN 'verse_id' ELSE 'id' END$a$),
      jsonb_build_array($a$  WHEN 'main_message_threads' THEN$a$, $a$  WHEN 'verse_engagement_settings' THEN
    -- MAIN-B5 C5-2.09.3 (D10): install the anonymous author's picture (the Verse's owner only).
    INSERT INTO public.verse_engagement_settings AS s (verse_id, anonymous_picture, updated_by, updated_at)
    SELECT x.verse_id, v #>> '{}', owner, now() FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = owner
    ON CONFLICT (verse_id) DO UPDATE SET anonymous_picture = EXCLUDED.anonymous_picture, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'main_message_threads' THEN$a$))),
    jsonb_build_object('fn', 'public.authorize_owned_media_v4(uuid,bigint)', 'pairs', jsonb_build_array(
      jsonb_build_array($a$ IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload'$a$,
        $a$ -- MAIN-B5 C5-2.09.3 (D10): an anonymous Verse author's picture, set by the Verse's owner, is shown to anyone who can see the Verse.
 FOR r IN SELECT s.verse_id FROM verse_engagement_settings s JOIN verses x ON x.verse_id=s.verse_id
   WHERE x.owner_user_id=o.owner_user_id AND s.anonymous_picture IS NOT NULL AND media_value_references_v1(to_jsonb(s.anonymous_picture),o) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_engagement_settings',r.verse_id::text,o.id) THEN CONTINUE; END IF;
  IF NOT media_verse_is_available_v1(r.verse_id) THEN CONTINUE; END IF;
  allowed:=true;
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload'$a$))));
  patch jsonb;
  pair jsonb;
BEGIN
  FOR patch IN SELECT * FROM jsonb_array_elements(patches) LOOP
    fn := patch->>'fn';
    def := pg_get_functiondef(fn::regprocedure);
    IF position('verse_engagement_settings' IN def) = 0 THEN
      RAISE NOTICE 'D10 rollback: % does not carry the change; skipped', fn;
      CONTINUE;
    END IF;
    FOR pair IN SELECT * FROM jsonb_array_elements(patch->'pairs') LOOP
      hits := (length(def) - length(replace(def, pair->>1, ''))) / length(pair->>1);
      IF hits <> 1 THEN
        RAISE EXCEPTION 'D10 rollback refused: a patched block occurs % times in % (expected 1)', hits, fn;
      END IF;
      def := replace(def, pair->>1, pair->>0);
    END LOOP;
    EXECUTE def;
  END LOOP;
END
$rollback$;
COMMIT;
