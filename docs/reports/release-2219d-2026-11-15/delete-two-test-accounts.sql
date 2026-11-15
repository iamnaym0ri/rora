-- OAuth retest (owner, 15 Nov 2026): delete the two owner-named test accounts for good, through Rora's own deletion
-- path, with no recovery hold, so their Apple and Google sign-ins can sign up afresh on the Android.
-- The 12 Nov free-emails W2 (owner-approved; sql/w2-delete-confirmed-accounts.sql) with new targets and guards:
--   * Targets by tag only: left(sha256('rora-oauth-retest-2026-11-15|' || id), 12). The owner named them by username;
--     each target's username hash must also be one of the two the owner gave (h1, h2). Exactly 2 targets.
--   * Refused outright: accounts 28 and 30, the brand account (tag 38c8fbe84c40 under this salt), any legal hold.
--   * The request is the API's own: request_account_deletion_v2 (hides content, archives owned Verses, notices only
--     OTHER members). The only departure, at the owner's instruction: no recovery hold (purge_after and the dormancy
--     restore_after = now, holdDays 0, not `forced`). The essential worker's next account-deletion sweep then runs
--     purgeAccount (legal hold check, Apple revocation, purge_account_database_v2 with the manifest). Nothing here
--     deletes a row.
--   * apply=0 rehearses and rolls back; apply=1 commits.
-- psql -v tags='{…,…}' -v h1=<sha256> -v h2=<sha256> -v apply=0|1 -v ON_ERROR_STOP=1 -f delete-two-test-accounts.sql
\if :{?tags}
\else
\set tags '{9a5f2e702392,e5b27bb1ffd9}'
\endif
\if :{?protected_tags}
\else
\set protected_tags '{38c8fbe84c40}'
\endif
BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('ort.protected_tags', :'protected_tags', true) IS NOT NULL AS guard_protected,
       set_config('ort.handles', :'h1' || ',' || :'h2', true) IS NOT NULL AS guard_handles;
CREATE TEMP TABLE ort_targets ON COMMIT DROP AS
  SELECT r.id,
         left(encode(sha256(convert_to('rora-oauth-retest-2026-11-15|' || r.id::text, 'UTF8')), 'hex'), 12) AS tag,
         encode(sha256(convert_to(lower(trim(both from r.username)), 'UTF8')), 'hex') AS handle_hash
    FROM public.rora r
   WHERE left(encode(sha256(convert_to('rora-oauth-retest-2026-11-15|' || r.id::text, 'UTF8')), 'hex'), 12) = ANY (:'tags'::text[]);
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ort_targets;
  IF n <> 2 THEN RAISE EXCEPTION 'oauth_retest_expected_two_targets (%)', n; END IF;
  IF EXISTS (SELECT 1 FROM ort_targets WHERE id IN (28, 30) OR tag = ANY (current_setting('ort.protected_tags')::text[])) THEN
    RAISE EXCEPTION 'oauth_retest_protected_account';
  END IF;
  IF EXISTS (SELECT 1 FROM ort_targets WHERE NOT (handle_hash = ANY (string_to_array(current_setting('ort.handles'), ',')))) THEN
    RAISE EXCEPTION 'oauth_retest_handle_mismatch';
  END IF;
  IF EXISTS (SELECT 1 FROM ort_targets WHERE public.account_child_safety_hold_v1(id) IS NOT NULL) THEN
    RAISE EXCEPTION 'oauth_retest_legal_hold';
  END IF;
END $$;
CREATE TEMP TABLE ort_requests ON COMMIT DROP AS
  SELECT t.tag, (public.request_account_deletion_v2(t.id, NULL, 'owner_operator', 'oauth-retest-2026-11-15')).id AS request_id
    FROM ort_targets t;
UPDATE public.account_deletion_requests d
   SET purge_after = LEAST(d.purge_after, clock_timestamp()),
       plan_snapshot = d.plan_snapshot || jsonb_build_object('holdDays', 0, 'closureKind', 'owner_operator', 'caseReference', 'oauth-retest-2026-11-15')
 WHERE d.id IN (SELECT request_id FROM ort_requests) AND d.status = 'pending';
UPDATE public.verse_dormancy_records SET restore_after = clock_timestamp()
 WHERE deletion_request_id IN (SELECT request_id FROM ort_requests) AND resolved_at IS NULL;
SELECT q.tag, d.status, (d.purge_after <= clock_timestamp()) AS due_now,
       jsonb_array_length(coalesce(d.plan_snapshot->'archivedVerseIds', '[]'::jsonb)) AS archived_verses,
       (SELECT count(*) FROM public.verse_dormancy_records v WHERE v.deletion_request_id = d.id AND v.resolved_at IS NULL AND v.restore_after <= clock_timestamp()) AS dormancy_due,
       (SELECT count(*) FROM public.account_lifecycle_notices n WHERE n.request_id = d.id) AS member_notices,
       (SELECT count(*) FROM public.account_lifecycle_notices n JOIN ort_targets t ON t.id = n.recipient_id WHERE n.request_id = d.id) AS notices_to_deleted
  FROM ort_requests q JOIN public.account_deletion_requests d ON d.id = q.request_id ORDER BY q.tag;
\if :apply
COMMIT;
\else
ROLLBACK;
\endif
