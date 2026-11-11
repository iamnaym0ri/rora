-- PhotoDNA switch-on grant, step 1: the private bucket `photodna-runtime`, from STORAGE METADATA ONLY.
-- Read only and rolled back. It never downloads, opens, copies or hashes an object (Microsoft's AI-agent notice):
-- it selects no object body, no eTag and no other content-derived value, only the bucket flag and each object's
-- name and stored size. Run it only after the owner says the bundle is uploaded.
--   docker run --rm -i --network host -e DATABASE_URL postgres:17 \
--     sh -c 'psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f -' < bucket-metadata.sql
-- Expected: one bucket row, public = false; exactly four objects, named hasher.mjs, photoDnaEdgeHash.js,
-- photoDnaEdgeHash.wasm and selfcheck.jpg. Anything else (no bucket, public, empty, a different name or count): STOP.
BEGIN TRANSACTION READ ONLY;
SELECT id, public FROM storage.buckets WHERE id = 'photodna-runtime';
SELECT name, (metadata ->> 'size')::bigint AS size_bytes
  FROM storage.objects
 WHERE bucket_id = 'photodna-runtime'
 ORDER BY name;
SELECT count(*) AS objects,
       count(*) FILTER (WHERE name IN ('hasher.mjs', 'photoDnaEdgeHash.js', 'photoDnaEdgeHash.wasm', 'selfcheck.jpg')) AS expected_names
  FROM storage.objects
 WHERE bucket_id = 'photodna-runtime';
ROLLBACK;
