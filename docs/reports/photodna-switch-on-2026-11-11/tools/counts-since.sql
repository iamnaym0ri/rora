-- PhotoDNA switch-on grant, steps 5-6: outcome COUNTS since switch-on. Read only and rolled back. No user id,
-- username, address, digest, case reference or content is selected: provider, classification and counts only.
--   docker run --rm -i --network host -e DATABASE_URL postgres:17 \
--     sh -c 'psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -v since="2026-11-12T00:00:00Z" -f -' < counts-since.sql
-- `since` = the time /health first showed photodna "ready" (step 4).
BEGIN TRANSACTION READ ONLY;
-- Known-content matches recorded since switch-on, by the provider that decided and its classification.
SELECT provider, classification, vendor_test, count(*) AS matches
  FROM public.child_safety_known_content_evidence
 WHERE detected_at >= :'since'::timestamptz
 GROUP BY provider, classification, vendor_test
 ORDER BY provider, classification, vendor_test;
-- Matches PhotoDNA took part in (it may share a match with Arachnid).
SELECT count(*) FILTER (WHERE 'photodna' = ANY (providers)) AS with_photodna,
       count(*) FILTER (WHERE 'photodna' = ANY (providers) AND vendor_test) AS photodna_vendor_test
  FROM public.child_safety_known_content_evidence
 WHERE detected_at >= :'since'::timestamptz;
-- Cases opened since switch-on (a vendor TEST match opens none: it suspends nobody and reports nothing).
SELECT count(*) AS cases_opened FROM public.child_safety_cases WHERE opened_at >= :'since'::timestamptz;
ROLLBACK;
