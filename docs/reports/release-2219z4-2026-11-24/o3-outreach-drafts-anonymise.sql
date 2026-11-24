-- O3 exception found by the automatic deletion verification (2.2.19z.4, #2752). NOT APPLIED: it rewrites rows in an
-- account-deletion path, so it waits for the owner's word through the coordinator.
--
-- The erasure that completed on 6 Nov 2026 at 17:12Z ran with the deletion manifest of that day. The manifest gained
-- verse_outreach_drafts.created_by_user_id (disposition: anonymise) on 7 Nov at 02:34Z (commit 442a255d7), so that
-- erasure left the erased account's id on 3 Verse outreach drafts (the column has no foreign key, so nothing else
-- caught it). Every later erasure applies the disposition; the other six completed erasures have none.
--
-- This applies the same disposition the purge applies today, to exactly those 3 rows, and refuses any other count.
-- After it: in the admin portal, Deletion requests, that item (state "copies found", Staff records: 3) is marked
-- Verified by the owner. The six others are verified by the system when their 30-day window ends (6-15 Dec).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ DECLARE n integer; BEGIN
 UPDATE public.verse_outreach_drafts d SET created_by_user_id = NULL
  FROM public.account_erasure_ledger l JOIN public.account_deletion_verifications v ON v.request_id = l.request_id
  WHERE d.created_by_user_id = l.user_id
    AND v.completed_at BETWEEN '2026-11-06T17:00:00Z' AND '2026-11-06T17:30:00Z'
    AND v.state = 'copies_found' AND v.copy_findings->>'staff_records' = '3';
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n <> 3 THEN RAISE EXCEPTION 'o3_outreach_expected_3_rows_got_%', n; END IF;
END $$;
COMMIT;
