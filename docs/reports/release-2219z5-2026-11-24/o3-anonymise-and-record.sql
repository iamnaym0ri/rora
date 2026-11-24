-- 2.2.19z.5 (#2780). The owner, 24 Nov: "let's go with the recommendation" (item 1 of #2774): apply the approved
-- anonymisation (docs/reports/release-2219z4-2026-11-24/o3-outreach-drafts-anonymise.sql, its UPDATE verbatim below),
-- and in the SAME transaction record the fix (migration 74, record_deletion_remediation_v1) so the automatic check
-- re-checks that item by itself on its next run. No portal click.
-- Exactly one item (the 6 Nov 17:12Z erasure, system copies_found, staff_records 3) and exactly 3 rows, or nothing.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ DECLARE n integer; req bigint; rev bigint; items integer; BEGIN
 SELECT count(*) INTO items FROM public.account_deletion_verifications v
  WHERE v.completed_at BETWEEN '2026-11-06T17:00:00Z' AND '2026-11-06T17:30:00Z'
    AND v.state = 'copies_found' AND v.system_outcome = 'copies_found' AND v.copy_findings->>'staff_records' = '3';
 IF items <> 1 THEN RAISE EXCEPTION 'o3_expected_1_item_got_%', items; END IF;
 SELECT v.request_id, v.revision INTO req, rev FROM public.account_deletion_verifications v
  WHERE v.completed_at BETWEEN '2026-11-06T17:00:00Z' AND '2026-11-06T17:30:00Z'
    AND v.state = 'copies_found' AND v.system_outcome = 'copies_found' AND v.copy_findings->>'staff_records' = '3';
 -- The approved UPDATE (o3-outreach-drafts-anonymise.sql), unchanged.
 UPDATE public.verse_outreach_drafts d SET created_by_user_id = NULL
  FROM public.account_erasure_ledger l JOIN public.account_deletion_verifications v ON v.request_id = l.request_id
  WHERE d.created_by_user_id = l.user_id
    AND v.completed_at BETWEEN '2026-11-06T17:00:00Z' AND '2026-11-06T17:30:00Z'
    AND v.state = 'copies_found' AND v.copy_findings->>'staff_records' = '3';
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n <> 3 THEN RAISE EXCEPTION 'o3_outreach_expected_3_rows_got_%', n; END IF;
 PERFORM public.record_deletion_remediation_v1(req, rev,
  '{"category":"staff_records","rows":3,"disposition":"anonymise","approved_by":"owner","reference":"#2780 o3-outreach-drafts"}'::jsonb);
END $$;
COMMIT;
