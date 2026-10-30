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
-- WHAT THIS ADDS: one new table, plus two plain indexes on existing tables for
-- the copy lookup (below). No existing column, function, RLS or grant changes.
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
--     image hash is the one admission already records for every upload
--     (media_upload_stages.sha256 with its object_id; Channel Hub attachments
--     carry their own sha256), kept while the object exists; nothing is
--     backfilled (owner, 30 Oct). Two indexes make that lookup by hash cheap.
--
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-29_06_takedown_requests.rollback.sql
-- refuses to drop the table while it holds any row.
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
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS takedown_requests_clock ON public.takedown_requests;
CREATE TRIGGER takedown_requests_clock BEFORE INSERT OR UPDATE ON public.takedown_requests
  FOR EACH ROW EXECUTE FUNCTION public.takedown_requests_clock_v1();
REVOKE ALL ON FUNCTION public.takedown_requests_clock_v1() FROM PUBLIC, anon, authenticated;

CREATE INDEX IF NOT EXISTS takedown_requests_open_due_idx ON public.takedown_requests (due_at) WHERE status IN ('received','in_review');

-- Copy lookup by the admission hash (existing tables; plain indexes, no data change).
CREATE INDEX IF NOT EXISTS media_upload_stages_sha256_object_idx ON public.media_upload_stages (sha256) WHERE object_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS channel_hub_message_attachments_sha256_idx ON public.channel_hub_message_attachments (sha256);

ALTER TABLE public.takedown_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.takedown_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.takedown_requests TO service_role;

COMMENT ON TABLE public.takedown_requests IS
  'TAKE IT DOWN Act notices (PS-SAFE-API-012). 48-hour removal clock fixed at receipt; no account required; the record is kept.';
COMMIT;
