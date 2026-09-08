-- Classified inventory for the historical `rora-media` bucket.
--
-- WHY THIS EXISTS
-- `authorize_owned_media` refuses anything it cannot classify — "Unclassified
-- historical objects stay inaccessible." That is the right default, but it made
-- the per-request authorizer undeployable: 315 of the 448 live objects in
-- `rora-media` had no row, so shipping the authorizer would have 404'd roughly
-- seven out of ten images on the platform.
--
-- The bucket is public today, so every one of those objects is currently
-- fetchable. This inventory therefore does not GRANT access. It records what
-- each object is, so the authorizer can keep serving what should be served and
-- revoke what should not — and so the bucket can eventually be made private
-- against a reviewed inventory, which the media-authority migration explicitly
-- deferred until one existed.
--
-- HOW EACH CLASS WAS DECIDED
-- Every object was classified from evidence, not from its path. The authorizer's
-- own rule — "do not guess audience from a folder name" — is taken literally:
-- the user-owned candidates were checked against every text/json column in the
-- public schema (1,044 columns) for a row referencing them.
--
--   independent  platform assets with no owner and no privacy interest: the CLIP
--                seed corpus and the built-in verse display images. `audience =
--                'independent'` is unconditionally readable, which is exactly
--                what these are today.
--   owner        user media, reachable only through the content that references
--                it. One object qualified: a Verse DM attachment, still
--                referenced by `dm_messages.media_url`, owned by its sender.
--
-- WHAT IS DELIBERATELY LEFT OUT
--   5 orphaned uploads. A full-schema scan found NO row anywhere referencing
--     them — a former post image, a profile background, a profile picture and
--     two board images whose content is gone. Registering them would preserve
--     public reachability for bytes nothing points at any more, which is the
--     "historical retained copies" problem, not a fix for it. Leaving them
--     unregistered makes the gateway refuse them. Their bytes still exist and
--     are still reachable at the raw Storage URL until the bucket is made
--     private; they are listed at the end of this file for that review.
--   2 `.emptyFolderPlaceholder` objects, which are Supabase folder artifacts
--     and not media at all.
--
-- Idempotent: re-running inserts nothing, because (bucket, object_key) is
-- unique and every statement is ON CONFLICT DO NOTHING. It never updates an
-- existing row, so the 133 rows classified on 2026-09-07 are untouched.
BEGIN;

-- ── The CLIP seed corpus (298) ───────────────────────────────────────────────
-- `aesthetic-seeds/aesthetics/<style>/{pos,neg}/<sha1>.jpg` — reference images
-- that train the aesthetic classifier. No uploader, no subject, no owner. They
-- are referenced from `verse_aesthetics_seed.image_url` and from eight
-- sub-account settings rows, so they are genuinely served, not merely stored.
INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id, audience, provenance)
SELECT 'rora-media', name, NULL, 'independent',
       'historical-inventory-classified:2026-09-08/clip-seed-corpus'
FROM storage.objects
WHERE bucket_id = 'rora-media'
  AND name LIKE 'aesthetic-seeds/%'
  AND name NOT LIKE '%.emptyFolderPlaceholder'
ON CONFLICT (bucket, object_key) DO NOTHING;

-- ── Built-in verse display assets (9) ────────────────────────────────────────
-- `verse/<slug>/displayImages/*` and the one legacy `verses/tech/...` variant —
-- the hero and background images shipped with the built-in Verses. Platform
-- artwork, not member uploads.
INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id, audience, provenance)
SELECT 'rora-media', name, NULL, 'independent',
       'historical-inventory-classified:2026-09-08/verse-display-asset'
FROM storage.objects
WHERE bucket_id = 'rora-media'
  AND name ~ '^verses?/[^/]+/displayImages/'
  AND name NOT LIKE '%.emptyFolderPlaceholder'
ON CONFLICT (bucket, object_key) DO NOTHING;

-- ── The one live user attachment (1) ─────────────────────────────────────────
-- A Verse DM attachment still referenced by `dm_messages.media_url`. Owner is
-- taken from the authoring row's sender, never from the `/28/`-style path
-- segment. Registered as `owner`, so it follows the DM membership branch of the
-- authorizer rather than becoming an anonymous bearer URL.
INSERT INTO public.owned_media_objects (bucket, object_key, owner_user_id, audience, provenance)
SELECT 'rora-media', o.name, a.user_id, 'owner',
       'historical-inventory-classified:2026-09-08/dm-attachment-authored-row'
FROM storage.objects o
JOIN dm_messages m
  ON m.media_url LIKE '%' || o.name
JOIN verse_sub_accounts a
  ON a.id = m.sender_subaccount_id
WHERE o.bucket_id = 'rora-media'
  AND o.name = 'verse/aesthetics/dm/50a596f5-9edb-40b9-8550-f450a7908417/'
              || '1771893988558-b546ddb3-97aa-435b-a4c1-3c9c25d2fa7b.jpg'
ON CONFLICT (bucket, object_key) DO NOTHING;

COMMIT;

-- ── Left unregistered on purpose, for the bucket-privatisation review ────────
-- No row in any of the 1,044 text/json columns of the public schema references
-- these. They are retained bytes without content.
--
--   shell/posts/28/1774299541259-71b90909-16ad-4030-aec7-f4fe004170dc.jpg
--   users/28/background/1773108174375-f17c564c-6887-44e3-9775-e595d936098a.jpg
--   users/69/pfp/1774253721119-8f2daca0-693d-48e1-9acd-5bdc39ec9582.png
--   verse/aesthetics/boards/28/1771708997576-53164eca-bc6c-4147-b1e6-922a0df8c938.jpg
--   verse/aesthetics/boards/28/1771820828233-ecf6bb3d-56f6-402d-97f5-799b1ca0956d.jpg
--
-- And two non-media artifacts:
--   verse/anime/displayImages/.emptyFolderPlaceholder
--   verse/car/displayImages/.emptyFolderPlaceholder
