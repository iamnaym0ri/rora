BEGIN;
CREATE TABLE IF NOT EXISTS public.owned_media_objects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 bucket text NOT NULL, object_key text NOT NULL,
 owner_user_id bigint, audience text NOT NULL DEFAULT 'owner' CHECK(audience IN ('owner','profile','independent')),
 created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
 provenance text NOT NULL DEFAULT 'upload',
 UNIQUE(bucket,object_key),
 CHECK(owner_user_id IS NOT NULL OR audience='independent')
);
ALTER TABLE public.owned_media_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owned_media_objects FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.owned_media_objects TO service_role;
-- Do not set the historical bucket private until its classified inventory and
-- URL rewrite have been reviewed. New uploads require a private origin already.

CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o owned_media_objects; reference text;
BEGIN
 SELECT * INTO o FROM owned_media_objects WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND OR account_is_hidden(o.owner_user_id) OR account_is_hidden(p_viewer) THEN RETURN; END IF;
 reference:='%'||o.id::text||'%';
 IF o.audience='independent' THEN RETURN NEXT o; RETURN; END IF;
 -- Once associated with closed or restricted content, even uploader preview
 -- must not become an ordinary back door into that environment/content.
 IF EXISTS(SELECT 1 FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE p.media::text LIKE reference AND (v.status IN ('archived','dormant','discarded','deleted','removed') OR EXISTS
    (SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='post' AND st.subject_id=p.id::text AND st.visibility_state<>'visible')))
 OR EXISTS(SELECT 1 FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=a.verse_id
   WHERE m.attachments::text LIKE reference AND (v.status IN ('archived','dormant','discarded','deleted','removed') OR EXISTS
    (SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse_dm_message' AND st.subject_id=m.id::text AND st.visibility_state<>'visible')))
 OR EXISTS(SELECT 1 FROM main_messages m JOIN moderation_subject_state st ON st.subject_type='main_dm_message' AND st.subject_id=m.id::text
   WHERE m.attachments::text LIKE reference AND st.visibility_state<>'visible')
 THEN RETURN; END IF;
 -- Ownership permits staging/preview, but never bypasses the deletion hold.
 IF p_viewer=o.owner_user_id THEN RETURN NEXT o; RETURN; END IF;
 IF o.audience='profile' THEN
  -- Shared-account identity images are intentionally public profile resources.
  RETURN NEXT o; RETURN;
 END IF;
 -- Post bytes follow the current post and Verse audience. Unknown/private
 -- account states fail closed rather than turning a copied URL into access.
 IF EXISTS(SELECT 1 FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE p.user_id=o.owner_user_id AND p.media::text LIKE reference
    AND NOT account_is_hidden(p.user_id) AND p.visibility='public'
    AND (v.verse_id IS NULL OR (v.status='active' AND (v.visibility='public' OR EXISTS
      (SELECT 1 FROM verse_memberships m WHERE m.verse_id=v.verse_id AND m.user_id=p_viewer AND m.status='active'))))
    AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='post' AND s.subject_id=p.id::text AND s.visibility_state<>'visible')
    AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=p.user_id AND st.settings #>> '{privacy,accountPrivate}'='true')
  ) THEN RETURN NEXT o; RETURN; END IF;
 -- A Main conversation attachment requires present thread membership on every
 -- fetch, including Range/HEAD. No anonymous bearer URL for private messages.
 IF p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM main_messages m JOIN main_message_participants mp ON mp.thread_id=m.thread_id
   WHERE mp.user_id=p_viewer AND m.sender_id=o.owner_user_id AND m.attachments::text LIKE reference
    AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='main_dm_message' AND s.subject_id=m.id::text AND s.visibility_state<>'visible'))
 THEN RETURN NEXT o; RETURN; END IF;
 IF p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM dm_messages m
   JOIN verse_sub_accounts author ON author.id=m.sender_subaccount_id
   JOIN dm_members dm ON dm.thread_id=m.thread_id JOIN verse_sub_accounts viewer ON viewer.id=dm.subaccount_id
   WHERE viewer.user_id=p_viewer AND viewer.deactivated_at IS NULL AND author.user_id=o.owner_user_id
    AND NOT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=author.verse_id AND v.status<>'active')
    AND m.attachments::text LIKE reference
    AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='verse_dm_message' AND s.subject_id=m.id::text AND s.visibility_state<>'visible'))
 THEN RETURN NEXT o; RETURN; END IF;
 -- General Verse chat/board/design paths have distinct room/private-board
 -- authorities. Until bound to those domain routes, only the uploader may
 -- retrieve an upload; do not guess audience from a folder name.
 RETURN;
END;
$$;
REVOKE ALL ON FUNCTION public.authorize_owned_media(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_owned_media(uuid,bigint) TO service_role;
-- Classified resource rows are an existing ownership/audience authority. This
-- fallback never makes an unreferenced historical object public.
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
 WHERE r.storage_bucket=p_bucket AND r.storage_object_key=p_key
 AND r.visibility='public' AND r.status='active' AND r.moderation_status='clean'
 AND r.deleted_at IS NULL AND r.archived_at IS NULL
 AND v.status='active' AND v.visibility='public' AND NOT account_is_hidden(r.created_by_user_id)
 AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='resource' AND s.subject_id=r.id::text AND s.visibility_state<>'visible'));
$$;
REVOKE ALL ON FUNCTION public.authorize_public_resource_media(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_public_resource_media(text,text) TO service_role;
COMMIT;
