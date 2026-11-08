CREATE TABLE public.media_admissions (id uuid DEFAULT gen_random_uuid(), state text, hold_reason text, assessment jsonb);
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'adult_policy_violation', '{}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"completed","outcome":"review"}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.video":{"status":"completed","outcome":"review"}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"http_503"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"image_error","rpcCode":13}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'coverage_incomplete', '{"capabilities":{"suitability.video":{"status":"failed","error":{"code":"video_error","rpcCode":3}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.video":{"status":"failed","error":{"code":"operation_window_exceeded"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"http_401"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'required_capability_unavailable', '{"capabilities":{"suitability.image":{"status":"unavailable_required","error":{"code":"permission_denied"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"image_error","rpcCode":7}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.video":{"status":"failed","error":{"code":"operation_error","rpcCode":16}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.video":{"status":"failed","error":{"code":"token_refresh_failed"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'coverage_incomplete', '{"capabilities":{"suitability.video":{"status":"failed","error":{"code":"inline_size_exceeded"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'screening_unavailable', '{"capabilities":{"suitability.image":{"status":"failed","error":{"code":"decode_failed"}}}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'adult_policy_violation', '{"childSafety":{"restrictedReview":true}}');
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('awaiting_review', 'unsupported_media_class', NULL);
INSERT INTO public.media_admissions (state, hold_reason, assessment) VALUES ('released','adult_policy_violation','{}');

   BEGIN TRANSACTION READ ONLY;
   WITH h AS (
     SELECT coalesce(a.hold_reason, '') AS hold_reason,
            coalesce(a.assessment #>> '{childSafety,restrictedReview}', 'false') = 'true' AS restricted,
            a.assessment #> '{capabilities,suitability.image}' AS img,
            a.assessment #> '{capabilities,suitability.video}' AS vid
       FROM public.media_admissions a
      WHERE a.state = 'awaiting_review')
   SELECT CASE
            WHEN restricted THEN 'D stays held: child-safety review'
            WHEN hold_reason IN ('adult_policy_violation', 'violent_imagery')
              THEN 'A likelihood hold (publishes under .2)'
            WHEN hold_reason NOT IN ('screening_unavailable', 'coverage_incomplete')
              THEN 'D stays held: setup, Rora read, unsupported, other'
            WHEN img ->> 'status' = 'completed' AND img ->> 'outcome' = 'review'
              THEN 'B image: Vision answered incompletely (publishes under .2)'
            WHEN vid ->> 'status' = 'completed' AND vid ->> 'outcome' = 'review'
              THEN 'B video: Video Intelligence answered incompletely (publishes under .2)'
            WHEN (img #>> '{error,code}' IN ('transport_error', 'malformed_response', 'image_error', 'request_too_large')
                  OR img #>> '{error,code}' ~ '^http_[0-9]{3}$')
                 AND img #>> '{error,code}' IS DISTINCT FROM 'http_401'
                 AND coalesce(img #>> '{error,rpcCode}', '') NOT IN ('7', '16')
              THEN 'C image: Vision error or timeout (publishes under .2)'
            WHEN (vid #>> '{error,code}' IN ('transport_error', 'malformed_operation', 'operation_not_found',
                                              'operation_window_exceeded', 'operation_error',
                                              'malformed_annotation_results', 'video_error', 'coverage_incomplete',
                                              'submissions_exhausted', 'empty_frames')
                  OR vid #>> '{error,code}' ~ '^http_[0-9]{3}$')
                 AND vid #>> '{error,code}' IS DISTINCT FROM 'http_401'
                 AND coalesce(vid #>> '{error,rpcCode}', '') NOT IN ('7', '16')
              THEN 'C video: Video Intelligence error or timeout (publishes under .2)'
            ELSE 'D stays held: setup (401, 403, RPC 7/16, no key), Rora read or limit, unsupported, other'
          END AS class,
          count(*)
     FROM h
    GROUP BY 1 ORDER BY 1;
   ROLLBACK;
   
-- expected: {'A': 1, 'B image': 1, 'B video': 1, 'C image': 2, 'C video': 2, 'D setup': 5, 'D own': 2, 'D child': 1, 'D other': 1}
-- disposable postgres:17 (8 Nov, second re-assembly): exit 0; A 1, B image 1, B video 1, C image 2, C video 2, D child-safety 1, D setup/own (screening_unavailable or coverage_incomplete hold) 6, D other hold reasons 2; the released row is excluded. Every row in its expected class.
