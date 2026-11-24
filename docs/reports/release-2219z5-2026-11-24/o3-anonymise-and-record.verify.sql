-- Read-only verify after o3-anonymise-and-record.sql: one row, every check true. No ids out.
WITH item AS (SELECT v.* FROM public.account_deletion_verifications v
  WHERE v.completed_at BETWEEN '2026-11-06T17:00:00Z' AND '2026-11-06T17:30:00Z'),
 last AS (SELECT p.actor_kind, p.payload FROM public.privilege_audit_log p, item
  WHERE p.action_type='account_deletion_verification' AND p.target_id='deletion-verification:'||item.request_id ORDER BY p.created_at DESC LIMIT 1)
SELECT
 (SELECT count(*) FROM item)=1 AS one_item,
 (SELECT count(*) FROM public.verse_outreach_drafts d JOIN public.account_erasure_ledger l ON d.created_by_user_id=l.user_id
   JOIN item ON item.request_id=l.request_id)=0 AS no_draft_carries_the_erased_id,
 (SELECT (state='copies_found' AND system_check_due_at IS NOT NULL) OR (state='pending' AND system_check ? 'remediated') FROM item) AS recheck_due_or_done,
 (SELECT actor_kind='system' AND payload->>'action' IN ('remediated','rechecked') FROM last) AS recorded_by_the_system;
