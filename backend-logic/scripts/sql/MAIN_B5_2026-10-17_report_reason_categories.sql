-- MAIN-B5 §6 (C5-6.1): REPORT CATEGORIES FOR MAIN'S REPORT OVERLAY
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Proven on disposable PostgreSQL 17.6
-- (tests/mainBatch5ReportReasons.pgproof.mjs). Applied only by the owner or the
-- owner's granted operator session, as one step of the MAIN-B5 release
-- proposal, BEFORE the backend that offers the new codes is deployed.
--
-- SENSITIVITY: touches a moderation table's constraint (AGENTS.md). It is a
-- widening: every value accepted before is accepted after, no row is rewritten
-- or deleted, and RLS, grants and indexes are untouched.
--
-- THE GAP. The owner's Report overlay lists ten reasons. Eight map onto codes
-- `content_reports_reason_code_check` already accepts (live catalog read
-- 2026-10-17):
--
--   CHECK (reason_code = ANY (ARRAY['illegal_content','csam','credible_threat',
--     'doxxing','targeted_harassment','spam','coordinated_abuse','self_harm',
--     'misinformation','adult_policy_violation','impersonation','copyright',
--     'other']))
--
-- Two do not: "Hate speech" and "Violence or gore". Filing them under an
-- existing code would either misfile them (gore is not a credible threat, and
-- credible_threat quarantines on arrival) or lose the category moderators are
-- asked to filter and group by. So the application vocabulary gains
-- `hate_speech` and `violent_content`, and the CHECK is widened to match it.
--
-- ORDER. Migrate, then deploy. A backend that offers the codes against the old
-- CHECK answers a report in those two categories with 503 report_unavailable
-- (and an error log) rather than storing it. The old backend never sends them,
-- so this constraint is safe to apply while R2 still serves.

-- LOCKING (corrected after iMac review R5). Two transactions:
--   1. DROP + ADD ... NOT VALID take an ACCESS EXCLUSIVE lock on
--      content_reports, held until that transaction COMMITs. Both statements
--      are catalog-only, so the lock lasts milliseconds, but every read and
--      write of content_reports waits for it (bounded by lock_timeout).
--      From this COMMIT on, the widened CHECK is enforced for every new row.
--   2. VALIDATE CONSTRAINT scans the existing rows under SHARE UPDATE
--      EXCLUSIVE, which does not block reads or writes.
-- If step 2 failed, the constraint would stay NOT VALID: still enforced for
-- new rows, only the old rows unverified (they all satisfy the wider list).

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.content_reports
  DROP CONSTRAINT IF EXISTS content_reports_reason_code_check;

ALTER TABLE public.content_reports
  ADD CONSTRAINT content_reports_reason_code_check
  CHECK (reason_code = ANY (ARRAY[
    'illegal_content', 'csam', 'credible_threat', 'doxxing', 'targeted_harassment',
    'spam', 'coordinated_abuse', 'self_harm', 'misinformation', 'adult_policy_violation',
    'impersonation', 'copyright', 'hate_speech', 'violent_content', 'other'
  ])) NOT VALID;

COMMENT ON CONSTRAINT content_reports_reason_code_check ON public.content_reports IS
  'ALL_REASON_CODES in moderationArch/shared/contracts.js. hate_speech and violent_content added by MAIN-B5 (2026-10-17) for the Main Report overlay.';

COMMIT;

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.content_reports
  VALIDATE CONSTRAINT content_reports_reason_code_check;

COMMIT;
