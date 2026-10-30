-- PLATFORM-SWEEP 06 — TAKE IT DOWN notice-and-removal requests (PS-SAFE-API-012;
-- D2-L3). Owner decision (29 Oct, Part 4): "request table, 48-hour clock in the
-- portal (alerts to the owner's phone), copy removal by media hash, request
-- record"; the public form needs no account. Pre-approved (A3).
--
-- SENSITIVE (repo rule: legal semantics). It defines how a legal notice is kept:
-- the record has no DELETE grant and its notice fields are frozen at receipt,
-- so the legal retention of these records is an owner decision to state in the
-- privacy text (PS-LEGAL-API-041). The owner's A3 approval covers this class.
--
-- WHAT THIS ADDS: two new tables (the notices and their removal runs) and one
-- function, plus two plain indexes on existing tables for the copy lookup (below). No existing column, function, RLS or grant changes.
--   - Anyone may file (no account, no foreign key to `rora`, so the account
--     purge manifest is unaffected). The API writes it with its own role.
--   - The 48-hour clock is fixed by the database at receipt (a trigger sets
--     received_at and due_at = received_at + 48 hours, checked) and the notice's
--     identity, payload and clock can never change afterwards.
--   - Idempotent submits: client_request_id is unique; request_sha256 is the
--     canonical payload hash, so a replay returns the same receipt and a
--     different payload under the same id is refused by the API.
--   - Requester contact and the locations are personal data: RLS on, nothing for
--     anon/authenticated; service_role may SELECT, INSERT and UPDATE (no DELETE:
--     the record is the legal record of the notice).
--   - Copy removal (30 Oct, coordinator decision on #1359; the TAKE IT DOWN Act's
--     reasonable efforts against known identical copies): the portal decision
--     removes the named items and every live item showing the same image, and
--     stores what it did in removal_record, written once and then frozen. The
--     notice closes as `removed` only with a COMPLETE run (#1379 R3): every
--     named item and every identical copy removed (or already removed), every
--     copy only a person can remove attested by the operator, and no copy left
--     beyond the batch or the scan. Each run is kept in takedown_removal_runs,
--     append-only; until a run is complete the notice stays open (in_review)
--     with its original deadline, and the next decision continues past what is
--     already removed. record_takedown_removal_v1 records a run and, when it is
--     complete, closes the notice, in one transaction under the notice's lock.
--     The image hash is the one admission already records for every upload
--     (media_upload_stages.sha256 with its object_id; Channel Hub attachments
--     carry their own sha256), kept while the object exists; nothing is
--     backfilled (owner, 30 Oct). Two indexes make that lookup by hash cheap.
--
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-29_06_takedown_requests.rollback.sql
-- refuses to drop the tables while either holds any row.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.takedown_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE CHECK (reference ~ '^TD-[A-HJ-NP-Z2-9]{10}$'),
  client_request_id uuid NOT NULL UNIQUE,
  request_sha256 text NOT NULL CHECK (request_sha256 ~ '^[a-f0-9]{64}$'),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','in_review','removed','not_found','invalid')),
  requester_role text NOT NULL CHECK (requester_role IN ('depicted_person','authorized_representative')),
  signature_name text NOT NULL CHECK (length(btrim(signature_name)) BETWEEN 2 AND 200),
  contact_email text NOT NULL CHECK (length(contact_email) BETWEEN 3 AND 320 AND position('@' IN contact_email) > 1),
  contact_phone text CHECK (contact_phone IS NULL OR length(contact_phone) BETWEEN 3 AND 40),
  content_locations jsonb NOT NULL
    CHECK (CASE WHEN jsonb_typeof(content_locations) = 'array' THEN jsonb_array_length(content_locations) BETWEEN 1 AND 20 ELSE false END),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 4000),
  good_faith_statement_version text NOT NULL CHECK (length(btrim(good_faith_statement_version)) BETWEEN 1 AND 64),
  good_faith_confirmed boolean NOT NULL CHECK (good_faith_confirmed IS TRUE),
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  due_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '48 hours'),
  alerted_at timestamptz,
  decided_at timestamptz,
  decided_by_account_id uuid REFERENCES public.privileged_accounts(id),
  decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 2000),
  -- What the removal decision did: named items and identical copies with their
  -- outcomes, and the copies only a person can remove. Written once.
  removal_record jsonb CHECK (removal_record IS NULL OR jsonb_typeof(removal_record) = 'object'),
  CONSTRAINT takedown_requests_due_48h CHECK (due_at = received_at + interval '48 hours'),
  CONSTRAINT takedown_requests_decided_pair CHECK ((status IN ('received','in_review')) = (decided_at IS NULL))
);
-- The database fixes the clock: received_at and due_at are set at INSERT from
-- the database's own time (whatever the caller sent), and a notice's identity,
-- payload and clock never change afterwards. Only the review fields move.
CREATE OR REPLACE FUNCTION public.takedown_requests_clock_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.received_at := clock_timestamp();
    NEW.due_at := NEW.received_at + interval '48 hours';
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.reference IS DISTINCT FROM OLD.reference
     OR NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR NEW.request_sha256 IS DISTINCT FROM OLD.request_sha256
     OR NEW.requester_role IS DISTINCT FROM OLD.requester_role OR NEW.signature_name IS DISTINCT FROM OLD.signature_name
     OR NEW.contact_email IS DISTINCT FROM OLD.contact_email OR NEW.contact_phone IS DISTINCT FROM OLD.contact_phone
     OR NEW.content_locations IS DISTINCT FROM OLD.content_locations OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.good_faith_statement_version IS DISTINCT FROM OLD.good_faith_statement_version
     OR NEW.good_faith_confirmed IS DISTINCT FROM OLD.good_faith_confirmed
     OR NEW.received_at IS DISTINCT FROM OLD.received_at OR NEW.due_at IS DISTINCT FROM OLD.due_at THEN
    RAISE EXCEPTION 'takedown_request_record_immutable';
  END IF;
  -- The removal record is written with the removal decision and never changes.
  IF OLD.removal_record IS NOT NULL AND NEW.removal_record IS DISTINCT FROM OLD.removal_record THEN
    RAISE EXCEPTION 'takedown_request_record_immutable';
  END IF;
  IF NEW.removal_record IS NOT NULL AND NEW.status IS DISTINCT FROM 'removed' THEN
    RAISE EXCEPTION 'takedown_removal_record_requires_removed';
  END IF;
  -- `removed` only with its record and a complete removal run (#1379 R3).
  IF NEW.status = 'removed' AND OLD.status IS DISTINCT FROM 'removed' AND (NEW.removal_record IS NULL
     OR to_regclass('public.takedown_removal_runs') IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.takedown_removal_runs r WHERE r.request_id = NEW.id AND r.complete)) THEN
    RAISE EXCEPTION 'takedown_removed_requires_complete_run';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS takedown_requests_clock ON public.takedown_requests;
CREATE TRIGGER takedown_requests_clock BEFORE INSERT OR UPDATE ON public.takedown_requests
  FOR EACH ROW EXECUTE FUNCTION public.takedown_requests_clock_v1();
REVOKE ALL ON FUNCTION public.takedown_requests_clock_v1() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS takedown_requests_open_due_idx ON public.takedown_requests (due_at) WHERE status IN ('received','in_review');

-- Every removal run of a notice (#1379 R3), append-only: what it did, item by item, and whether
-- it was complete. `complete` must agree with the record: no named item or copy outstanding
-- (failed, or attested-pending for a copy only a person can remove), nothing truncated, the
-- scan not cut short. A missing or malformed count makes the run incomplete, never complete.
CREATE TABLE IF NOT EXISTS public.takedown_removal_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.takedown_requests(id),
  run_number integer NOT NULL CHECK (run_number >= 1),
  actor_account_id uuid NOT NULL REFERENCES public.privileged_accounts(id),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  complete boolean NOT NULL,
  record jsonb NOT NULL CHECK (jsonb_typeof(record) = 'object' AND pg_column_size(record) <= 262144),
  CONSTRAINT takedown_removal_runs_number UNIQUE (request_id, run_number),
  CONSTRAINT takedown_removal_runs_complete CHECK (complete = coalesce(
    jsonb_typeof(record -> 'namedOutstanding') = 'number' AND (record ->> 'namedOutstanding')::numeric = 0
    AND jsonb_typeof(record -> 'copiesOutstanding') = 'number' AND (record ->> 'copiesOutstanding')::numeric = 0
    AND record -> 'copiesTruncated' = 'false'::jsonb AND record -> 'scanLimited' = 'false'::jsonb, false))
);
CREATE OR REPLACE FUNCTION public.takedown_removal_runs_append_only_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'takedown_removal_runs_append_only';
END $$;
DROP TRIGGER IF EXISTS takedown_removal_runs_append_only ON public.takedown_removal_runs;
CREATE TRIGGER takedown_removal_runs_append_only BEFORE UPDATE OR DELETE ON public.takedown_removal_runs
  FOR EACH ROW EXECUTE FUNCTION public.takedown_removal_runs_append_only_v1();
REVOKE ALL ON FUNCTION public.takedown_removal_runs_append_only_v1() FROM PUBLIC, anon, authenticated;

-- One removal run: (outcome, run_number, status, decided_at). outcome: removed (the run was
-- complete and closed the notice), open (recorded; the notice stays open, in_review), closed
-- (the notice was already closed; nothing recorded), not_found. One transaction under the
-- notice's row lock, so two decisions can't interleave and a close always has its run.
CREATE OR REPLACE FUNCTION public.record_takedown_removal_v1(p_reference text, p_actor uuid, p_complete boolean, p_record jsonb, p_note text)
 RETURNS TABLE(outcome text, run_number integer, status text, decided_at timestamptz)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  n public.takedown_requests%ROWTYPE;
  next_run integer;
BEGIN
  IF p_reference IS NULL OR p_actor IS NULL OR p_complete IS NULL OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'record_takedown_removal_v1: reference, actor, completeness and record are required';
  END IF;
  IF p_complete AND length(btrim(coalesce(p_note, ''))) = 0 THEN RAISE EXCEPTION 'record_takedown_removal_v1: a note is required to close'; END IF;
  SELECT * INTO n FROM public.takedown_requests t WHERE t.reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RETURN QUERY SELECT 'not_found'::text, NULL::integer, NULL::text, NULL::timestamptz; RETURN; END IF;
  IF n.status NOT IN ('received', 'in_review') THEN RETURN QUERY SELECT 'closed'::text, NULL::integer, n.status, n.decided_at; RETURN; END IF;
  SELECT coalesce(max(r.run_number), 0) + 1 INTO next_run FROM public.takedown_removal_runs r WHERE r.request_id = n.id;
  INSERT INTO public.takedown_removal_runs (request_id, run_number, actor_account_id, complete, record)
  VALUES (n.id, next_run, p_actor, p_complete, p_record);
  IF p_complete THEN
    UPDATE public.takedown_requests t SET status = 'removed', decided_at = clock_timestamp(), decided_by_account_id = p_actor,
      decision_note = btrim(p_note), removal_record = p_record || jsonb_build_object('run', next_run)
    WHERE t.id = n.id RETURNING * INTO n;
    RETURN QUERY SELECT 'removed'::text, next_run, n.status, n.decided_at; RETURN;
  END IF;
  IF n.status = 'received' THEN UPDATE public.takedown_requests t SET status = 'in_review' WHERE t.id = n.id RETURNING * INTO n; END IF;
  RETURN QUERY SELECT 'open'::text, next_run, n.status, NULL::timestamptz;
END $$;
REVOKE ALL ON FUNCTION public.record_takedown_removal_v1(text, uuid, boolean, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_takedown_removal_v1(text, uuid, boolean, jsonb, text) TO service_role;

-- Copy lookup by the admission hash (existing tables; plain indexes, no data change).
CREATE INDEX IF NOT EXISTS media_upload_stages_sha256_object_idx ON public.media_upload_stages (sha256) WHERE object_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS channel_hub_message_attachments_sha256_idx ON public.channel_hub_message_attachments (sha256);

ALTER TABLE public.takedown_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.takedown_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.takedown_requests TO service_role;
ALTER TABLE public.takedown_removal_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.takedown_removal_runs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.takedown_removal_runs TO service_role;

COMMENT ON TABLE public.takedown_requests IS
  'TAKE IT DOWN Act notices (PS-SAFE-API-012). 48-hour removal clock fixed at receipt; no account required; the record is kept.';
COMMIT;
