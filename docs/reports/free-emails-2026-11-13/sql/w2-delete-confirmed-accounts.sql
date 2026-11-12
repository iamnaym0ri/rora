-- Free-emails brief (owner, 12 Nov 2026), write W2: delete the three owner-confirmed accounts for good, through
-- Rora's own deletion path, with no 30-day recovery hold and no notice to them.
--
--   * Targets are named only by their step-0 tag: left(sha256('rora-free-emails-2026-11-13|' || id), 12). The owner
--     confirmed each (E3 holder 5554ff89…, E4 holder 3950a548…, E5 holder 13e51988…) with the rule "as long as it is
--     not @iamnaym0ri, @mr.jj or @rora". Accounts 28 and 30 and the brand account (tag 85a6a523…) are refused outright.
--   * The request is the API's own: request_account_deletion_v2 (hides content, archives owned Verses, queues the
--     ordinary "A Verse you joined has closed" notice to OTHER members, never to the account itself).
--   * The only departure, at the owner's instruction: no recovery hold. Exactly as close_confirmed_underage_account_v1
--     does for a reviewed closure (purge_after = LEAST(purge_after, now), the dormancy restore_after = now, holdDays 0),
--     without its `forced` flag, which is reserved for under-age closures. So the essential worker's next
--     account-deletion sweep (every 60 s) runs purgeAccount -> runCleanupPrerequisites (legal hold, fails closed) ->
--     revokeAppleForCleanup -> purge_account_database_v2 with the manifest. Nothing here deletes a row.
--   * A legal hold (account_child_safety_hold_v1) refuses the whole run before any write.
--   * Re-run safe: an account already purged no longer resolves; an open request is returned as is (the function's own
--     rule) and purge_after is only ever moved earlier.
-- psql -v tags='{5554ff894e68,3950a548527c,13e51988c3f8}' -v ON_ERROR_STOP=1 -f w2-delete-confirmed-accounts.sql
\if :{?tags}
\else
\set tags '{5554ff894e68,3950a548527c,13e51988c3f8}'
\endif
\if :{?protected_tags}
\else
\set protected_tags '{85a6a5230acd}'
\endif
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('fe.protected_tags', :'protected_tags', true);
CREATE TEMP TABLE fe_w2_targets ON COMMIT DROP AS
  SELECT r.id, left(encode(sha256(convert_to('rora-free-emails-2026-11-13|' || r.id::text, 'UTF8')), 'hex'), 12) AS tag
    FROM public.rora r
   WHERE left(encode(sha256(convert_to('rora-free-emails-2026-11-13|' || r.id::text, 'UTF8')), 'hex'), 12) = ANY (:'tags'::text[]);
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM fe_w2_targets;
  IF n > 3 THEN RAISE EXCEPTION 'free_emails_w2_too_many_targets'; END IF;
  IF EXISTS (SELECT 1 FROM fe_w2_targets WHERE id IN (28, 30) OR tag = ANY (current_setting('fe.protected_tags')::text[])) THEN
    RAISE EXCEPTION 'free_emails_w2_protected_account';
  END IF;
  IF EXISTS (SELECT 1 FROM fe_w2_targets WHERE public.account_child_safety_hold_v1(id) IS NOT NULL) THEN
    RAISE EXCEPTION 'free_emails_w2_legal_hold';
  END IF;
END $$;
CREATE TEMP TABLE fe_w2_requests ON COMMIT DROP AS
  SELECT t.tag, (public.request_account_deletion_v2(t.id, NULL, 'owner_operator', 'free-emails-2026-11-13')).id AS request_id
    FROM fe_w2_targets t;
UPDATE public.account_deletion_requests d
   SET purge_after = LEAST(d.purge_after, clock_timestamp()),
       plan_snapshot = d.plan_snapshot || jsonb_build_object('holdDays', 0, 'closureKind', 'owner_operator', 'caseReference', 'free-emails-2026-11-13')
 WHERE d.id IN (SELECT request_id FROM fe_w2_requests) AND d.status = 'pending';
UPDATE public.verse_dormancy_records SET restore_after = clock_timestamp()
 WHERE deletion_request_id IN (SELECT request_id FROM fe_w2_requests) AND resolved_at IS NULL;
SELECT q.tag, d.status, (d.purge_after <= clock_timestamp()) AS due_now,
       jsonb_array_length(coalesce(d.plan_snapshot->'archivedVerseIds', '[]'::jsonb)) AS archived_verses,
       (SELECT count(*) FROM public.account_lifecycle_notices n WHERE n.request_id = d.id) AS member_notices,
       (SELECT count(*) FROM public.account_lifecycle_notices n JOIN fe_w2_targets t ON t.id = n.recipient_id WHERE n.request_id = d.id) AS notices_to_deleted
  FROM fe_w2_requests q JOIN public.account_deletion_requests d ON d.id = q.request_id ORDER BY q.tag;
COMMIT;
