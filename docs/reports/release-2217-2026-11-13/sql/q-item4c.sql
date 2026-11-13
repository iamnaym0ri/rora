\pset footer off
BEGIN READ ONLY;
WITH legacy AS (
  SELECT vs.versetype, split_part(substring(profiledata::jsonb->>'pfp' from '/storage/v1/object/public/(.*)$'),'/',1) AS bucket,
         substring(profiledata::jsonb->>'pfp' from '/storage/v1/object/public/[^/]+/([^?]*)') AS key
  FROM verse_sub_accounts vs WHERE profiledata::jsonb->>'pfp' LIKE 'https://tsghhaohnxlbdsrawsbc.supabase.co/%')
SELECT versetype, bucket, count(*) legacy_pfps, count(o.id) present_in_storage
FROM legacy l LEFT JOIN storage.objects o ON o.bucket_id=l.bucket AND o.name=l.key GROUP BY 1,2 ORDER BY 1;
-- Main profile pictures with the dead host too (rora_profiles?)
SELECT count(*) FILTER (WHERE profile_picture LIKE 'https://tsghhaohnxlbdsrawsbc.supabase.co/%') legacy_main_pfp, count(*) main_profiles FROM profiles;
ROLLBACK;
