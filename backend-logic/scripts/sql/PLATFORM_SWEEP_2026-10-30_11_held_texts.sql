-- PLATFORM-SWEEP 11 — held text (PS-SAFE-API-011 hold tier; owner Part 4:
-- borderline text is held; coordinator decision 29 Oct: build the hold path).
-- Pre-approved (A3). SENSITIVE (listed separately): a new table holding
-- users' undelivered message text for moderator review.
--
-- WHAT: public.held_texts, one row per held write. The submitted text lives
-- in `request` ONLY while the row is undecided ('held', or 'releasing' while a
-- moderator's release runs) (CHECK): a decision or expiry clears it, and the
-- decision record (surface, term ids, list versions, decision, its detail
-- code, times, moderator, when the sender was told) is kept until
-- `retain_until` (1 year).
--   - 'releasing' is the release claim (release_claimed_at/_by): one release
--     at a time; a claim left by a crashed release can be taken over after 10
--     minutes (heldTextService), never decided automatically;
--   - notified_at: the sender's notice was written (only on decided rows), so
--     the maintenance job re-sends a notice that failed.
--   - release_in_doubt_at: a release attempt whose outcome is unknown (the
--     write may have happened). A row carrying it can never be 'held' again
--     (CHECK), so it can never be refused, withdrawn or expired as if nothing
--     was written (the iMac's reviews #1289/#1293, R1/R2): only the write
--     fence below decides it (a receipt namespace), else it closes
--     'unresolved' (outcome unknown, the sender is told to check).
--   - target_context / held_fields: the place (non-text identities: Verse,
--     thread, post, work, comment, channel ids) and the field receipt (which
--     fields the release applies, which it never applies). Kept with the
--     decision record, unlike the text (R4).
--   - user_id → rora ON DELETE CASCADE, and classified PURGE in the deletion
--     manifest (roraArch/contracts/accountDeletion.js), so a purge removes it;
--   - receipt-first in the operation's own namespace: one row per (user,
--     operation_scope, operation key), where the scope is the namespace of the
--     write it stands for (client_operation:<kind>, verse_dm_operation,
--     channel_hub:<verseId>, or the route), and request_hash is the keyed
--     fingerprint of the exact request (the reliable layer's verifier), so a
--     retry of the same request finds the same held item and a different
--     request under that operation is a conflict (the iMac's review, H1);
--   - text_digest and request_hash are keyed verifier digests (never a plain
--     hash of private draft text, which a dictionary could reverse);
--   - RLS on, no policy; only service_role (the backend) reads or writes.
--
-- THE WRITE FENCE (the iMac's review #1301, R2: one terminal-outcome class).
-- A keyed held write shares its operation id with the ordinary write it stands
-- for, and an ordinary request of the same operation can already be past the
-- gate when the copy is held. Its commit can therefore land at any time before,
-- during or after a decision. A read of the receipt before the decision cannot
-- rule that out, so the database decides, under ONE lock per operation
-- (pg_advisory_xact_lock(hashtextextended('held-op:<user>:<scope>:<id>', 0))):
--   - held_text_decision_fence (BEFORE UPDATE on held_texts): a held or
--     releasing row that is being decided as refused, release_failed, expired,
--     withdrawn or unresolved takes the lock, then reads the operation's
--     receipt in a fresh statement (it sees a commit that was in flight when it
--     waited). A receipt → the row is recorded released / operation_committed
--     instead (no notice: the sender's own write is in place). The sender's
--     tombstone (client_cancelled, migration 10) → withdrawn (no notice).
--     Otherwise the decision stands.
--   - held_text_receipt_fence (BEFORE INSERT on client_operation_receipts,
--     verse_dm_operation_receipts, channel_hub_send_receipts): every receipt is
--     written in the same transaction as its write. It takes the same lock and
--     refuses (SQLSTATE RMS11, operation_decided) when that operation's held
--     row was decided as not written (refused, release_failed, expired,
--     withdrawn), which rolls the whole write back. So a decision recorded as
--     not written stays true for good.
--   Rows with no receipt namespace (unkeyed, or a route without a receipt)
--   have no second writer of the same operation: the held row is the only
--   record, and its compare-and-set transitions decide alone.
--   SENSITIVE (listed separately): the receipt fence is a new trigger on three
--   EXISTING tables. It refuses only a write whose operation's held copy was
--   already decided as not written; no row is read or rewritten by applying it.
-- Prerequisite (checked, the migration refuses otherwise): the three receipt
-- tables and client_operation_tombstones exist.
--
-- Rollback (data-preserving): ..._11_held_texts.rollback.sql refuses while any
-- row exists (held text or a decision record: the fence must stay while a
-- decision exists), otherwise drops the fence and the table.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.client_operation_receipts') IS NULL OR to_regclass('public.verse_dm_operation_receipts') IS NULL
     OR to_regclass('public.channel_hub_send_receipts') IS NULL OR to_regclass('public.client_operation_tombstones') IS NULL THEN
    RAISE EXCEPTION 'held_texts prerequisite missing: the receipt tables and client_operation_tombstones must exist';
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.held_texts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  surface text NOT NULL CONSTRAINT held_texts_surface_shape CHECK (surface ~ '^[a-z_]{1,40}$'),
  route_method text NOT NULL CONSTRAINT held_texts_method CHECK (route_method IN ('POST', 'PATCH', 'PUT')),
  route_path text NOT NULL CONSTRAINT held_texts_route_path CHECK (char_length(route_path) BETWEEN 1 AND 200),
  kind text NOT NULL CONSTRAINT held_texts_kind CHECK (kind IN ('create', 'edit')),
  target_type text CONSTRAINT held_texts_target_type CHECK (target_type IS NULL OR target_type ~ '^[a-z_]{1,40}$'),
  target_id text CONSTRAINT held_texts_target_id CHECK (target_id IS NULL OR char_length(target_id) BETWEEN 1 AND 120),
  operation_scope text NOT NULL CONSTRAINT held_texts_operation_scope CHECK (char_length(operation_scope) BETWEEN 1 AND 160),
  operation_key text CONSTRAINT held_texts_operation_key CHECK (operation_key IS NULL OR char_length(operation_key) BETWEEN 1 AND 120),
  request_hash text NOT NULL CONSTRAINT held_texts_request_hash CHECK (request_hash ~ '^vfy\.[a-z0-9]+\.[a-z0-9][a-z0-9_.-]{0,31}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' AND char_length(request_hash) <= 512),
  request jsonb CONSTRAINT held_texts_request_size CHECK (request IS NULL OR pg_column_size(request) <= 65536),
  text_digest text NOT NULL CONSTRAINT held_texts_digest CHECK (text_digest ~ '^vfy\.[a-z0-9]+\.[a-z0-9][a-z0-9_.-]{0,31}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' AND char_length(text_digest) <= 512),
  term_ids text[] NOT NULL,
  list_versions text[] NOT NULL,
  -- withdrawn: the sender withdrew it before review (nothing written; no notice).
  -- unresolved: a release whose outcome no durable record can establish (no
  -- receipt, no fence), closed at expiry without a replay; the text is cleared.
  state text NOT NULL DEFAULT 'held' CONSTRAINT held_texts_state CHECK (state IN ('held', 'releasing', 'released', 'refused', 'release_failed', 'expired', 'withdrawn', 'unresolved')),
  target_context jsonb NOT NULL DEFAULT '{}'::jsonb CONSTRAINT held_texts_target_context CHECK (jsonb_typeof(target_context) = 'object' AND pg_column_size(target_context) <= 4096),
  held_fields jsonb NOT NULL DEFAULT '{}'::jsonb CONSTRAINT held_texts_held_fields CHECK (jsonb_typeof(held_fields) = 'object' AND pg_column_size(held_fields) <= 4096),
  -- One clock reading for both (the iMac's review: two clock_timestamp() calls drifted).
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
  decided_at timestamptz,
  decided_by uuid,
  decision_detail text CONSTRAINT held_texts_decision_detail CHECK (decision_detail IS NULL OR decision_detail ~ '^[a-z0-9_]{1,80}$'),
  retain_until timestamptz,
  release_claimed_at timestamptz,
  release_claimed_by uuid,
  release_in_doubt_at timestamptz,
  notified_at timestamptz,
  -- The text exists only while undecided; a decided row carries its decision
  -- time and its retention end; only a releasing row carries a claim; only a
  -- decided row can have been notified. Every side is a non-NULL boolean
  -- (IS NULL / IN on a NOT NULL column), so no CHECK can pass on an unknown.
  CONSTRAINT held_texts_text_only_while_held CHECK ((state IN ('held', 'releasing')) = (request IS NOT NULL)),
  -- Both decision timestamps, or neither (the iMac's review, H4: an equality
  -- with an AND on one side passed a decided row carrying only one of them).
  CONSTRAINT held_texts_decided_shape CHECK (
    (state IN ('held', 'releasing') AND decided_at IS NULL AND retain_until IS NULL)
    OR (state NOT IN ('held', 'releasing') AND decided_at IS NOT NULL AND retain_until IS NOT NULL)),
  CONSTRAINT held_texts_claim_shape CHECK ((state = 'releasing') = (release_claimed_at IS NOT NULL)),
  CONSTRAINT held_texts_notified_shape CHECK (notified_at IS NULL OR state NOT IN ('held', 'releasing')),
  -- An attempt that may have written never returns to 'held' (refusal,
  -- withdrawal and expiry act only on 'held'), so a refused or expired row
  -- never carries it. A withdrawn row can (the sender's tombstone fenced the
  -- operation: nothing was or can be written).
  CONSTRAINT held_texts_in_doubt_shape CHECK (release_in_doubt_at IS NULL OR state IN ('releasing', 'released', 'release_failed', 'unresolved', 'withdrawn'))
);
CREATE UNIQUE INDEX IF NOT EXISTS held_texts_operation ON public.held_texts (user_id, operation_scope, operation_key) WHERE operation_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS held_texts_user_state ON public.held_texts (user_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS held_texts_queue ON public.held_texts (created_at) WHERE state IN ('held', 'releasing');
CREATE INDEX IF NOT EXISTS held_texts_expiry ON public.held_texts (expires_at) WHERE state = 'held';
CREATE INDEX IF NOT EXISTS held_texts_unnotified ON public.held_texts (decided_at) WHERE notified_at IS NULL AND state IN ('released', 'refused', 'release_failed', 'expired', 'withdrawn', 'unresolved');
-- In-doubt and stale releases the maintenance job reconciles at expiry.
CREATE INDEX IF NOT EXISTS held_texts_releasing ON public.held_texts (expires_at) WHERE state = 'releasing';
CREATE INDEX IF NOT EXISTS held_texts_retention ON public.held_texts (retain_until) WHERE retain_until IS NOT NULL;
ALTER TABLE public.held_texts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.held_texts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.held_texts TO service_role;

-- The decision side of the fence (see THE WRITE FENCE above).
CREATE OR REPLACE FUNCTION public.held_text_decision_fence_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  op uuid; op_kind text; verse bigint; committed boolean := false; cancelled boolean := false;
BEGIN
  IF OLD.operation_key IS NULL OR OLD.operation_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NEW;
  END IF;
  op := OLD.operation_key::uuid;
  IF OLD.operation_scope LIKE 'client_operation:%' THEN
    op_kind := substr(OLD.operation_scope, 18);
  ELSIF OLD.operation_scope ~ '^channel_hub:[1-9][0-9]{0,17}$' THEN
    verse := substr(OLD.operation_scope, 13)::bigint;
  ELSIF OLD.operation_scope <> 'verse_dm_operation' THEN
    RETURN NEW;  -- no receipt namespace: the held row is the only record of this write
  END IF;
  -- Waits for a write of this operation that is still in flight (its receipt fence holds the lock).
  PERFORM pg_advisory_xact_lock(hashtextextended('held-op:' || OLD.user_id::text || ':' || OLD.operation_scope || ':' || op::text, 0));
  -- Fresh statements after the wait: they see that write's receipt if it committed.
  IF op_kind IS NOT NULL THEN
    committed := EXISTS (SELECT 1 FROM public.client_operation_receipts r
                          WHERE r.user_id = OLD.user_id AND r.kind = op_kind AND r.operation_id = op);
    cancelled := NOT committed AND EXISTS (SELECT 1 FROM public.client_operation_tombstones t
                          WHERE t.user_id = OLD.user_id AND t.kind = op_kind AND t.operation_id = op
                            AND coalesce(t.reason, 'client_cancelled') = 'client_cancelled');
  ELSIF verse IS NOT NULL THEN
    committed := EXISTS (SELECT 1 FROM public.channel_hub_send_receipts r
                          WHERE r.actor_user_id = OLD.user_id AND r.verse_id = verse AND r.action_id = op);
  ELSE
    committed := EXISTS (SELECT 1 FROM public.verse_dm_operation_receipts r
                          WHERE r.user_id = OLD.user_id AND r.operation_id = op);
  END IF;
  IF committed THEN
    NEW.state := 'released';
    NEW.decision_detail := 'operation_committed';
    NEW.notified_at := coalesce(NEW.notified_at, clock_timestamp());
  ELSIF cancelled THEN
    NEW.state := 'withdrawn';
    NEW.decision_detail := 'sender_withdrawn';
    NEW.notified_at := coalesce(NEW.notified_at, clock_timestamp());
  END IF;
  RETURN NEW;
END $$;

-- The write side: refuses a receipt (and so its write) once the operation's held copy was decided as not written.
CREATE OR REPLACE FUNCTION public.held_text_receipt_fence_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  row_value jsonb := to_jsonb(NEW); uid bigint; scope text; op uuid;
BEGIN
  IF TG_ARGV[0] = 'client_operation' THEN
    uid := (row_value ->> 'user_id')::bigint; scope := 'client_operation:' || (row_value ->> 'kind'); op := (row_value ->> 'operation_id')::uuid;
  ELSIF TG_ARGV[0] = 'verse_dm_operation' THEN
    uid := (row_value ->> 'user_id')::bigint; scope := 'verse_dm_operation'; op := (row_value ->> 'operation_id')::uuid;
  ELSIF TG_ARGV[0] = 'channel_hub' THEN
    uid := (row_value ->> 'actor_user_id')::bigint; scope := 'channel_hub:' || ((row_value ->> 'verse_id')::bigint)::text; op := (row_value ->> 'action_id')::uuid;
  ELSE
    RAISE EXCEPTION 'held_text_receipt_fence_v1: unknown namespace %', TG_ARGV[0];
  END IF;
  IF uid IS NULL OR op IS NULL OR scope IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('held-op:' || uid::text || ':' || scope || ':' || op::text, 0));
  IF EXISTS (SELECT 1 FROM public.held_texts h
              WHERE h.user_id = uid AND h.operation_scope = scope AND h.operation_key = op::text
                AND h.state IN ('refused', 'release_failed', 'expired', 'withdrawn')) THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS11', MESSAGE = 'operation_decided';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.held_text_decision_fence_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.held_text_receipt_fence_v1() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS held_text_decision_fence ON public.held_texts;
CREATE TRIGGER held_text_decision_fence BEFORE UPDATE ON public.held_texts
  FOR EACH ROW
  WHEN (OLD.state IN ('held', 'releasing') AND NEW.state IN ('refused', 'release_failed', 'expired', 'withdrawn', 'unresolved'))
  EXECUTE FUNCTION public.held_text_decision_fence_v1();
DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.client_operation_receipts;
CREATE TRIGGER held_text_receipt_fence BEFORE INSERT ON public.client_operation_receipts
  FOR EACH ROW EXECUTE FUNCTION public.held_text_receipt_fence_v1('client_operation');
DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.verse_dm_operation_receipts;
CREATE TRIGGER held_text_receipt_fence BEFORE INSERT ON public.verse_dm_operation_receipts
  FOR EACH ROW EXECUTE FUNCTION public.held_text_receipt_fence_v1('verse_dm_operation');
DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.channel_hub_send_receipts;
CREATE TRIGGER held_text_receipt_fence BEFORE INSERT ON public.channel_hub_send_receipts
  FOR EACH ROW EXECUTE FUNCTION public.held_text_receipt_fence_v1('channel_hub');
COMMIT;
