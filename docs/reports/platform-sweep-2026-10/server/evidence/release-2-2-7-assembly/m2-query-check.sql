CREATE TABLE public.media_admissions (id uuid DEFAULT gen_random_uuid(), state text, hold_reason text, assessment jsonb);
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES
 ('awaiting_review','adult_policy_violation','{}'),
 ('awaiting_review','screening_unavailable','{"capabilities":{"suitability.image":{"status":"completed","outcome":"review"}}}'),
 ('awaiting_review','screening_unavailable','{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"http_503"}}}}'),
 ('awaiting_review','screening_unavailable','{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"http_401"}}}}'),
 ('awaiting_review','screening_unavailable','{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"decode_failed"}}}}'),
 ('awaiting_review','adult_policy_violation','{"childSafety":{"restrictedReview":true}}'),
 ('awaiting_review','unsupported_media_class',NULL),
 ('released','adult_policy_violation','{}');

   BEGIN TRANSACTION READ ONLY;
   SELECT CASE
            WHEN coalesce(a.assessment #>> '{childSafety,restrictedReview}', 'false') = 'true'
              THEN 'D stays held: child-safety review'
            WHEN a.hold_reason IN ('adult_policy_violation', 'violent_imagery')
              THEN 'A likelihood hold (publishes under .2)'
            WHEN a.hold_reason = 'screening_unavailable'
                 AND a.assessment #>> '{capabilities,suitability.image,status}' = 'completed'
                 AND a.assessment #>> '{capabilities,suitability.image,outcome}' = 'review'
              THEN 'B Vision answered incompletely (publishes under .2)'
            WHEN a.hold_reason = 'screening_unavailable'
                 AND (a.assessment #>> '{capabilities,suitability.image,error,code}'
                        IN ('transport_error', 'malformed_response', 'image_error', 'request_too_large')
                      OR (a.assessment #>> '{capabilities,suitability.image,error,code}' ~ '^http_[0-9]{3}$'
                          AND a.assessment #>> '{capabilities,suitability.image,error,code}' <> 'http_401'))
              THEN 'C Vision error or timeout (publishes under .2)'
            ELSE 'D stays held: setup, Rora read, video, unsupported, other'
          END AS class,
          count(*)
     FROM public.media_admissions a
    WHERE a.state = 'awaiting_review'
    GROUP BY 1 ORDER BY 1;
   ROLLBACK;
   
-- disposable postgres:17 (8 Nov): exit 0; A 1, B 1, C 1, D child-safety 1, D other 3 (http_401, decode_failed, unsupported); the released row is excluded
