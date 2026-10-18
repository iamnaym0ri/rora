-- MAIN-B5 §6 rollback: restore the pre-B5 reason CHECK.
--
-- NOT NEEDED to roll the backend back to Railway 19ff295a: the widened CHECK
-- accepts everything the old backend sends. Use this only to return the
-- constraint itself to its old text, and only while no report uses a new code.
-- It never deletes or rewrites a report: if any row carries hate_speech or
-- violent_content it raises and changes nothing, and the owner decides.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $b5_rollback$
DECLARE n bigint;
BEGIN
  SELECT count(*) INTO n FROM public.content_reports WHERE reason_code IN ('hate_speech', 'violent_content');
  IF n > 0 THEN
    RAISE EXCEPTION 'MAIN-B5 rollback refused: % report(s) use hate_speech/violent_content; no row is changed', n;
  END IF;
END
$b5_rollback$;

ALTER TABLE public.content_reports
  DROP CONSTRAINT IF EXISTS content_reports_reason_code_check;

ALTER TABLE public.content_reports
  ADD CONSTRAINT content_reports_reason_code_check
  CHECK (reason_code = ANY (ARRAY[
    'illegal_content', 'csam', 'credible_threat', 'doxxing', 'targeted_harassment',
    'spam', 'coordinated_abuse', 'self_harm', 'misinformation', 'adult_policy_violation',
    'impersonation', 'copyright', 'other'
  ]));

COMMIT;
