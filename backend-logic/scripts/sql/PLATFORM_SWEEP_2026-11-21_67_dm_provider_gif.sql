-- REFINEMENT List 01 S4 (L1), migration 67: a Look Into picker GIF as a GIPHY reference (forward). Approved by the
-- coordinator for the owner's GIF decision (#2430: M1 + L1 + H1); ships in release 2.2.19q before the API deploy.
--
-- Owner, 21 Nov 2026: GIFs load straight from GIPHY; Rora never fetches, scans or stores a picker GIF. A Look Into
-- message (dm_messages) has no column outside the media-admission trigger's inputs (attachments, media_url,
-- media_storage_*), so a GIPHY URL there would be held for human review as unverified external media. This adds
-- one nullable column the trigger never reads (media_safety_message_items_v1 is unchanged), holding only the
-- server-resolved reference: {provider:'giphy', providerId, url, previewUrl, width, height}. The API returns it as
-- one more `attachments` item.
--
-- The CHECK keeps any writer to GIPHY's CDN (https, media*.giphy.com / i.giphy.com) and the provider id pattern.
-- No default (no table rewrite), no row is changed, no grant, RLS, trigger or function is touched: the table-level
-- privileges and policies cover the new column as they cover the others. A deleted message (or an erased account's
-- messages, deleted whole) takes the reference with it.
-- Execute: service_role/owner. Verify: …_67_dm_provider_gif.verify.sql. Rollback: …_67_dm_provider_gif.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m67$ BEGIN
  IF to_regclass('public.dm_messages') IS NULL THEN RAISE EXCEPTION 'm67_precondition: dm_messages is missing'; END IF;
  IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='dm_messages' AND column_name='provider_gif') THEN
    RAISE EXCEPTION 'm67_precondition: provider_gif exists';
  END IF;
END $m67$;

ALTER TABLE public.dm_messages ADD COLUMN provider_gif jsonb NULL;
ALTER TABLE public.dm_messages ADD CONSTRAINT dm_messages_provider_gif_giphy CHECK (
  provider_gif IS NULL OR (
    jsonb_typeof(provider_gif) = 'object'
    AND provider_gif ->> 'provider' = 'giphy'
    AND coalesce(provider_gif ->> 'providerId', '') ~ '^[A-Za-z0-9_-]{1,100}$'
    AND coalesce(provider_gif ->> 'url', '') ~ '^https://(media[0-9]?|i)\.giphy\.com/[^\s#]*$'
    AND length(provider_gif ->> 'url') <= 2000
    AND (provider_gif -> 'previewUrl' IS NULL OR jsonb_typeof(provider_gif -> 'previewUrl') = 'null'
      OR coalesce(provider_gif ->> 'previewUrl', '') ~ '^https://(media[0-9]?|i)\.giphy\.com/[^\s#]*$')
  )
);
COMMENT ON COLUMN public.dm_messages.provider_gif IS
 'REFINEMENT List 01 S4: a picker GIF as a GIPHY reference {provider, providerId, url, previewUrl, width, height}, resolved by id on the server and shown straight from GIPHY. Not admitted media (the admission trigger does not read it); written by the API only.';
COMMIT;
