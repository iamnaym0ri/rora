-- MAIN-B5 round 2: read-only verification of D8, D9 and D10, one row per check
-- (step, check, ok, detail). Written at round-2 assembly; the D9 anchor and the
-- D10 anchor pairs below are copied programmatically from the R files
-- backend-logic/scripts/sql/MAIN_B5R2_2026-10-19_dm_shared_post_media.sql and
-- MAIN_B5R2_2026-10-19_anonymous_author_picture.sql, so they are the anchors
-- those migrations require.
--
-- Run ONLY inside: BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY; ... ROLLBACK;
-- It reads the catalog and pg_get_functiondef; it writes nothing.
--
-- Expected before the release: every P and INV row t; every D8, D9, D10 row f.
-- After each step: that step's rows t; P and INV rows still t.
-- P rows read t either when the anchor is present exactly once (not yet
-- applied) or when the step is already applied; anything else is drift: stop.
WITH
fdef AS (
  SELECT 'authorize_owned_media_v4' AS fn, pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure) AS def
  UNION ALL SELECT 'media_safety_slot_target_check_v1', pg_get_functiondef('public.media_safety_slot_target_check_v1(text,text,jsonb,bigint)'::regprocedure)
  UNION ALL SELECT 'media_safety_install_slot_v1', pg_get_functiondef('public.media_safety_install_slot_v1(media_admissions)'::regprocedure)
),
d10 AS (
  SELECT split_part(split_part(p->>'fn', '(', 1), '.', 2) AS fn, p->'pairs' AS pairs
  FROM jsonb_array_elements(jsonb_build_array(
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
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload'$a$))))) p
),
d10hits AS (
  SELECT d.fn, f.def, position('verse_engagement_settings' IN f.def) > 0 AS applied,
         array_agg((length(f.def) - length(replace(f.def, x.a->>0, ''))) / length(x.a->>0) ORDER BY x.n) AS hits
  FROM d10 d JOIN fdef f USING (fn), jsonb_array_elements(d.pairs) WITH ORDINALITY x(a, n)
  GROUP BY d.fn, f.def
),
tbl AS (SELECT to_regclass('public.verse_engagement_settings') AS t),
cols AS (
  SELECT string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod) || CASE WHEN a.attnotnull THEN '!' ELSE '' END, ',' ORDER BY a.attnum) AS c
  FROM pg_attribute a, tbl WHERE tbl.t IS NOT NULL AND a.attrelid = tbl.t AND a.attnum > 0 AND NOT a.attisdropped
),
cons AS (
  SELECT string_agg(c.conname || ':' || c.contype::text || CASE WHEN c.contype = 'f' THEN ':' || c.confrelid::regclass::text || ':' || c.confdeltype::text ELSE '' END, ',' ORDER BY c.conname) AS c
  FROM pg_constraint c, tbl WHERE tbl.t IS NOT NULL AND c.conrelid = tbl.t
),
helper AS (SELECT to_regprocedure('public.media_post_shared_with_v1(bigint,bigint)') AS h)
SELECT 'P' AS step, 'D9 anchor in authorize_owned_media_v4' AS check,
       (position('media_post_shared_with_v1' IN def) > 0 OR (SELECT count(*) FROM regexp_matches(def, '\(r\.verse_id IS NULL AND r\.visibility=''followers'' AND friend\);\s*END IF;', 'g')) = 1) AS ok,
       CASE WHEN position('media_post_shared_with_v1' IN def) > 0 THEN 'applied'
            ELSE 'anchor hits=' || (SELECT count(*) FROM regexp_matches(def, '\(r\.verse_id IS NULL AND r\.visibility=''followers'' AND friend\);\s*END IF;', 'g')) END AS detail
  FROM fdef WHERE fn = 'authorize_owned_media_v4'
UNION ALL
SELECT 'P', 'D10 anchors in ' || fn, applied OR hits = array_fill(1, ARRAY[cardinality(hits)]),
       CASE WHEN applied THEN 'applied' ELSE 'anchor hits=' || hits::text END
  FROM d10hits
UNION ALL
SELECT 'P', 'no carriage return in ' || fn, position(E'\r' IN def) = 0, length(def)::text FROM fdef
UNION ALL
SELECT 'D8', 'table verse_engagement_settings exists', t IS NOT NULL, coalesce(t::text, 'absent') FROM tbl
UNION ALL
SELECT 'D8', 'columns', coalesce(c = 'verse_id:integer!,comments_members_only:boolean!,anonymous_name:text,anonymous_picture:text,updated_by:bigint,updated_at:timestamp with time zone!', false), coalesce(c, 'absent') FROM cols
UNION ALL
SELECT 'D8', 'constraints (pk, two checks, two fks)',
       coalesce(c = 'verse_engagement_settings_anonymous_name_check:c,verse_engagement_settings_anonymous_picture_check:c,verse_engagement_settings_pkey:p,verse_engagement_settings_updated_by_fkey:f:rora:n,verse_engagement_settings_verse_id_fkey:f:verses:c', false),
       coalesce(c, 'absent') FROM cons
UNION ALL
SELECT 'D8', 'RLS on, no policy',
       coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = t) AND NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = t), false),
       coalesce((SELECT 'rls=' || relrowsecurity || ' policies=' || (SELECT count(*) FROM pg_policy WHERE polrelid = t) FROM pg_class WHERE oid = t), 'absent') FROM tbl
UNION ALL
SELECT 'D8', 'grants: service_role S/I/U/D; anon and authenticated none',
       coalesce(t IS NOT NULL
         AND has_table_privilege('service_role', t, 'SELECT') AND has_table_privilege('service_role', t, 'INSERT')
         AND has_table_privilege('service_role', t, 'UPDATE') AND has_table_privilege('service_role', t, 'DELETE')
         AND NOT has_table_privilege('anon', t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
         AND NOT has_table_privilege('authenticated', t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'), false),
       coalesce((SELECT relacl::text FROM pg_class WHERE oid = t), 'absent') FROM tbl
UNION ALL
SELECT 'D9', 'index main_messages_shared_content_idx', to_regclass('public.main_messages_shared_content_idx') IS NOT NULL,
       coalesce(pg_get_indexdef(to_regclass('public.main_messages_shared_content_idx')), 'absent')
UNION ALL
SELECT 'D9', 'helper media_post_shared_with_v1: SECURITY DEFINER; no EXECUTE for anon, authenticated',
       coalesce(h IS NOT NULL AND (SELECT prosecdef FROM pg_proc WHERE oid = h)
         AND NOT has_function_privilege('anon', h, 'EXECUTE') AND NOT has_function_privilege('authenticated', h, 'EXECUTE'), false),
       coalesce((SELECT 'secdef=' || prosecdef || ' acl=' || coalesce(proacl::text, 'default') FROM pg_proc WHERE oid = h), 'absent') FROM helper
UNION ALL
SELECT 'D9', 'authorize_owned_media_v4 calls the helper', position('media_post_shared_with_v1' IN def) > 0, '' FROM fdef WHERE fn = 'authorize_owned_media_v4'
UNION ALL
SELECT 'D10', fn || ' carries verse_engagement_settings', applied, '' FROM d10hits
UNION ALL
SELECT 'INV', p.proname || ': SECURITY DEFINER, owner postgres, ACL unchanged',
       p.prosecdef AND pg_get_userbyid(p.proowner) = 'postgres'
         AND coalesce(p.proacl::text, '') = CASE p.proname WHEN 'authorize_owned_media_v4' THEN '{postgres=X/postgres,service_role=X/postgres}' ELSE '{postgres=X/postgres}' END,
       coalesce(p.proacl::text, 'default')
  FROM pg_proc p WHERE p.oid IN ('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure,
    'public.media_safety_slot_target_check_v1(text,text,jsonb,bigint)'::regprocedure, 'public.media_safety_install_slot_v1(media_admissions)'::regprocedure)
ORDER BY 1, 2;
