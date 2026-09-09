-- Exact, observed historical context alias; not an inference from object keys.
-- 34 authored posts / 82 registered objects use grunge as verse_id while their
-- own active persona resolves to the actual predefined Aesthetics Verse.
-- The original rows and their visibility/moderation remain unchanged.
BEGIN;
CREATE TABLE public.media_legacy_context_aliases (
 context_label text PRIMARY KEY,verse_type text NOT NULL,evidence_reference text NOT NULL
);
INSERT INTO media_legacy_context_aliases VALUES('grunge','aesthetics','legacy-post-context-audit.json; authored persona and real predefined Verse');
ALTER TABLE media_legacy_context_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_legacy_context_aliases FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_legacy_context_aliases TO service_role;
CREATE OR REPLACE FUNCTION public.media_resolve_verse_v1(p_verse text,p_subaccount bigint,p_owner bigint) RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE a verse_sub_accounts; candidates bigint[]; context_type text;
BEGIN
 IF p_verse IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO a FROM verse_sub_accounts WHERE id=p_subaccount AND user_id=p_owner AND deactivated_at IS NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_verse ~ '^[0-9]+$' THEN
  SELECT array_agg(v.verse_id) INTO candidates FROM verses v WHERE v.verse_id::text=p_verse
   AND (a.verse_id=v.verse_id OR (a.verse_id IS NULL AND v.is_predefined
    AND media_canonical_verse_type_v1(v.template_key)=media_canonical_verse_type_v1(a.versetype)));
 ELSE
  context_type:=media_canonical_verse_type_v1(p_verse);
  SELECT coalesce((SELECT l.verse_type FROM media_legacy_context_aliases l
    WHERE l.context_label=p_verse AND l.verse_type=media_canonical_verse_type_v1(a.versetype)),context_type) INTO context_type;
  SELECT array_agg(v.verse_id) INTO candidates FROM verses v WHERE v.is_predefined
   AND media_canonical_verse_type_v1(v.template_key)=context_type
   AND media_canonical_verse_type_v1(a.versetype)=context_type
   AND (a.verse_id IS NULL OR a.verse_id=v.verse_id);
 END IF;
 IF cardinality(candidates)=1 THEN RETURN candidates[1]; END IF;
 RETURN NULL;
END $$;
COMMIT;
