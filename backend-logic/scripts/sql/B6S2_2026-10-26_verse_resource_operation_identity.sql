-- VERSE-B6S2 CP05-RECOVERY-01 (android #909/#911): a resource create whose
-- answer was lost becomes settleable.
--
-- Owner standing decision (25 Oct): migration work is pre-approved, applied
-- ONLY at release under the owner's written grant in the server's direct
-- session. Never through the relay.
--
-- PURPOSE
--   `POST /verses/:id/resources` (text, link, file upload) had no settlement:
--   after a lost answer the client could not tell a committed item from a
--   refused, held or still-in-flight one (titles aren't unique; a held upload
--   is visible only to its creator). The API now accepts B5's
--   `Idempotency-Key` header: the same key and payload answer the committed
--   resource (`replayed`), a different payload is 409, and
--   GET …/resources/operations/:operationId reads the outcome. This migration
--   stores the key on the row and makes it unique per creator, so two
--   concurrent sends of the same operation commit once.
--
-- WHAT CHANGES (additive)
--   1. verse_resources gains three nullable columns: client_operation_id
--      (uuid); client_request_hash (text, a keyed fingerprint of the request, as
--      B5's receipts store it; never the payload itself); and
--      client_requested_placement (jsonb, {scopeType, scopeId} of the placement
--      the keyed create asked for, or NULL). With it, a replay and the
--      settlement read can say whether that placement is attached, so a create
--      whose placement failed never settles as a full success (iMac SR-RESOPS-01,
--      #916; amended before any application).
--   2. A partial UNIQUE index on (verse_id, created_by_user_id,
--      client_operation_id) WHERE client_operation_id IS NOT NULL.
--
-- AFFECTED: verse_resources only. No existing row changes (no backfill: rows
--   created before this have no key and are never replayed). No RLS, grant,
--   constraint or function change; the table's existing grants cover the new
--   columns. No foreign key is added, so the account-deletion guard (every FK to
--   rora needs a manifest entry) is unaffected.
-- LOCKS: ADD COLUMN without a default is metadata-only; CREATE UNIQUE INDEX
--   takes a SHARE lock for the build (the live table is small: S27). Bounded
--   by lock_timeout.
-- COMPATIBILITY: an API without this migration answers a keyed create
--   `503 reliable_operation_unavailable` before any write (the lookup finds no
--   column); unkeyed creates are unchanged. Release order: before the API.
-- VERIFY (owner-run, read-only): the three columns exist and are nullable; the
--   unique partial index exists with the WHERE clause; service_role can SELECT
--   the columns (D-066 runtime read); RLS on verse_resources unchanged.
-- ROLLBACK: B6S2_2026-10-26_verse_resource_operation_identity.rollback.sql
--   drops the index and the three columns (the operation keys are lost; resources
--   are untouched). Roll the API back first: the new API needs the columns for
--   keyed creates.
-- SENSITIVITY: low (additive columns and an index on an existing table; no
--   data rewrite, no authority change). Pre-approved.

BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.verse_resources
  ADD COLUMN IF NOT EXISTS client_operation_id uuid,
  ADD COLUMN IF NOT EXISTS client_request_hash text,
  ADD COLUMN IF NOT EXISTS client_requested_placement jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS verse_resources_client_operation_key
  ON public.verse_resources (verse_id, created_by_user_id, client_operation_id)
  WHERE client_operation_id IS NOT NULL;

COMMIT;
