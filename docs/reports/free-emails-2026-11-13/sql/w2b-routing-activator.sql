-- Free-emails brief, W2b: unblock the confirmed E4 holder's purge (a purge blocker that predates this work).
--
-- purge_account_database_v2 anonymises intelligence_routing_revisions.{created_by,activated_by}_account_id (manifest:
-- ANONYMISE). This account activated the routing revision that is still ACTIVE (Seq 2, 4 Sep 2026), before
-- privileged activation existed, so that row has no activated_by_privileged_account_id. The CHECK
-- intelligence_routing_active_shape (added NOT VALID on 4 Sep) tolerates the legacy row as it is, but re-checks it on
-- ANY update, so the purge's anonymising UPDATE always fails and the whole purge rolls back.
--
-- This applies the manifest's own disposition to this one account early: the constraint is dropped, the two columns
-- are anonymised for this account only, and the constraint is re-added byte-identical and NOT VALID, all in one
-- transaction (pg_get_constraintdef compared before and after). Routing itself (status, revision, note, dates) is not
-- touched. The purge's UPDATE then matches nothing and the purge proceeds. Target named only by its step-0 tag.
\if :{?tag}
\else
\set tag 3950a548527c
\endif
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TEMP TABLE w2b_target ON COMMIT DROP AS
  SELECT r.id FROM public.rora r
   WHERE left(encode(sha256(convert_to('rora-free-emails-2026-11-13|' || r.id::text, 'UTF8')), 'hex'), 12) = :'tag'
     AND EXISTS (SELECT 1 FROM public.account_deletion_requests d WHERE d.cleanup_user_id = r.id AND d.status IN ('pending', 'purging'));
CREATE TEMP TABLE w2b_def ON COMMIT DROP AS
  SELECT pg_get_constraintdef(c.oid) AS def, c.convalidated FROM pg_constraint c
   WHERE c.conrelid = 'public.intelligence_routing_revisions'::regclass AND c.conname = 'intelligence_routing_active_shape';
DO $$
BEGIN
  IF (SELECT count(*) FROM w2b_target) <> 1 THEN RAISE EXCEPTION 'free_emails_w2b_target_not_in_deletion'; END IF;
  IF (SELECT count(*) FROM w2b_def) <> 1 OR (SELECT convalidated FROM w2b_def) THEN RAISE EXCEPTION 'free_emails_w2b_constraint_unexpected'; END IF;
  IF (SELECT def FROM w2b_def) <> 'CHECK (((status <> ''active''::text) OR ((activated_at IS NOT NULL) AND (activated_by_privileged_account_id IS NOT NULL)))) NOT VALID' THEN
    RAISE EXCEPTION 'free_emails_w2b_constraint_changed';
  END IF;
END $$;
SELECT count(*) FILTER (WHERE activated_by_account_id IN (SELECT id FROM w2b_target)) AS activated_rows,
       count(*) FILTER (WHERE created_by_account_id IN (SELECT id FROM w2b_target)) AS created_rows
  FROM public.intelligence_routing_revisions;
ALTER TABLE public.intelligence_routing_revisions DROP CONSTRAINT intelligence_routing_active_shape;
UPDATE public.intelligence_routing_revisions SET activated_by_account_id = NULL WHERE activated_by_account_id IN (SELECT id FROM w2b_target);
UPDATE public.intelligence_routing_revisions SET created_by_account_id = NULL WHERE created_by_account_id IN (SELECT id FROM w2b_target);
ALTER TABLE public.intelligence_routing_revisions ADD CONSTRAINT intelligence_routing_active_shape
  CHECK (((status <> 'active'::text) OR ((activated_at IS NOT NULL) AND (activated_by_privileged_account_id IS NOT NULL)))) NOT VALID;
DO $$
BEGIN
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c WHERE c.conrelid = 'public.intelligence_routing_revisions'::regclass
       AND c.conname = 'intelligence_routing_active_shape' AND NOT c.convalidated) IS DISTINCT FROM (SELECT def FROM w2b_def) THEN
    RAISE EXCEPTION 'free_emails_w2b_constraint_not_restored';
  END IF;
END $$;
SELECT status, revision_seq, activated_at IS NOT NULL AS activated, activated_by_account_id IS NULL AS activator_erased FROM public.intelligence_routing_revisions ORDER BY revision_seq;
\if :{?apply}
\else
\set apply rehearsal
\endif
SELECT (:'apply' = 'unblock-e4-holder-purge') AS w2b_commit \gset
\if :w2b_commit
COMMIT;
\echo W2b COMMITTED
\else
\if :{?then_purge}
SELECT 'purge rehearsal' AS step, jsonb_array_length(public.purge_account_database_v2(d.id, d.claim_token, :'then_purge'::jsonb, NULL)) AS report_rows
  FROM public.account_deletion_requests d WHERE d.cleanup_user_id IN (SELECT id FROM w2b_target) AND d.status = 'purging';
SELECT count(*) AS account_rows_left FROM public.rora WHERE id IN (SELECT id FROM w2b_target);
\endif
ROLLBACK;
\echo W2b REHEARSAL ROLLED BACK
\endif
