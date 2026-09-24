-- MEDIA CONTENT RESTRICTIONS — the byte gate's copy of a post's classification
-- (Track B / Phase 7.5, §3 "Attachments, thumbnails, video Range and downloads")
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Per this phase's brief no production
-- migration is authorised; it is applied to the isolated proof database and
-- verified there, and the operator applies it with the rest of the Phase 7.5
-- set. It is additive: one new table, no change to any existing column,
-- constraint, grant, function or RLS posture.
--
-- THE PROBLEM IT SOLVES. `resolveMediaDelivery` tests ANONYMOUS authority
-- first, deliberately: "a logged-in participant's ability to view an image is
-- not public authority, and a session must not personalize cached bytes". That
-- is the right rule for caching and it means a public post's media is served to
-- anyone holding the URL, with no session and a public cache policy.
--
-- So filtering a marked post out of a feed does nothing to its bytes. The URL
-- still works, the CDN may still hold it, and a 16-year-old who has the link —
-- or anyone they send it to — gets the file. The brief is blunt about this:
-- do not claim that client hiding secures a public origin URL; find and repair
-- the publication and cache bypasses Rora controls. This is that repair.
--
-- WHY A SEPARATE TABLE RATHER THAN A COLUMN ON `owned_media_objects`.
-- Restriction is a property of the POST the object is published in, not of the
-- object: the same upload can be reused, and a moderator can classify a post
-- long after its media was stored. Keeping it separate also means no existing
-- media row is rewritten by this phase, which keeps the change reversible —
-- dropping this table restores exactly the previous behaviour.
--
-- WHAT IT DOES NOT DO. It does not make a restricted object private to its
-- owner, and it does not revoke bytes already delivered or already in an
-- intermediary cache. It removes the object from the ANONYMOUS, PUBLICLY
-- CACHEABLE path, so every request for it is resolved against a session and a
-- current age instead. An already-downloaded file is gone; that limit is
-- stated in the report rather than papered over.

BEGIN;

CREATE TABLE IF NOT EXISTS public.media_content_restrictions (
  bucket         text        NOT NULL,
  object_key     text        NOT NULL,
  -- The strongest classification of any post this object is published in.
  classification text        NOT NULL,
  -- The post the restriction was derived from. CASCADE because a restriction
  -- with no post is not evidence of anything, and leaving it behind would fence
  -- an object for a reason nobody can look up.
  post_id        bigint      NOT NULL REFERENCES public.rora_posts(id) ON DELETE CASCADE,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_content_restrictions_pkey PRIMARY KEY (bucket, object_key, post_id),
  CONSTRAINT media_content_restrictions_classification_check
    CHECK (classification IN ('mature', 'prohibited'))
);

-- The byte gate's lookup: "is this object restricted at all", on every request
-- for a restricted object. Primary-key order already serves (bucket,
-- object_key) prefix lookups, so no second index is added.

COMMENT ON TABLE public.media_content_restrictions IS
  'Objects that must not be served on the anonymous, publicly cacheable media path because the post publishing them is classified mature or prohibited (Phase 7.5). Only restricted objects appear here; an absent row means unrestricted.';
COMMENT ON COLUMN public.media_content_restrictions.classification IS
  'Only restrictive values are stored. `general` is represented by the absence of a row, so the common case costs no storage and no write.';

ALTER TABLE public.media_content_restrictions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_content_restrictions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_content_restrictions TO service_role;

COMMIT;
