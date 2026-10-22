-- VERSE-B6 SR6-04 (iMac server review #593): one OPEN report per member and target.
--
-- Purpose: `POST /verses/:id/moderation/reports` deduplicates a member's
-- still-open report of the same target (set 3, R2). A read-before-insert can't
-- hold that promise when two requests overlap (a retry after a timeout while
-- the original is still running, or a double tap): both read "no prior" and
-- both insert. This partial unique index is the durable boundary. The second
-- writer fails with 23505 and the B6 service answers with the first report.
--
-- Scope: member reports only (`reporter_type = 'user'`), while still open
-- (`open`, `reviewing`, `escalated`). Two different members reporting the same
-- target stay two reports; a resolved or dismissed report never blocks a new
-- one; service and operator filings are unaffected. NULLS NOT DISTINCT makes
-- "no channel" equal "no channel" with exactly the equality the service's
-- read uses (`is null` / `eq`), so the 23505 winner is always found by it.
--
-- Affected records: none rewritten. Live state read 2026-10-21 (read-only,
-- PostgreSQL 17.6): 0 rows in public.verse_moderation_reports, 0 duplicate
-- groups, 56 kB. Locks: CREATE INDEX takes a SHARE lock on the table for the
-- build (instant at this size; writes wait, reads don't); lock_timeout bounds
-- the wait. No backfill. Grants/RLS unchanged.
-- Order: apply AFTER the B6 API is live. The deployed API (1805fe28) has no
-- duplicate read, so with this index a member's second open report of the
-- same target would answer 500 (nothing lost, first report kept) instead of
-- filing a duplicate. The B6 API maps 23505 to the existing report.
-- Pre-check before applying: the duplicate-group query in the release
-- proposal must return 0 rows; otherwise this file fails atomically and
-- changes nothing. Rollback:
-- VERSE_B6_2026-10-21_verse_report_open_uniqueness.rollback.sql (drops only
-- this index; no data).
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE UNIQUE INDEX IF NOT EXISTS verse_moderation_reports_open_member_target_uniq
  ON public.verse_moderation_reports (
    verse_id,
    reporter_user_id,
    target_type,
    channel_id,
    room_id,
    message_id,
    reported_user_id
  )
  NULLS NOT DISTINCT
  WHERE reporter_type = 'user' AND status IN ('open', 'reviewing', 'escalated');
COMMIT;
