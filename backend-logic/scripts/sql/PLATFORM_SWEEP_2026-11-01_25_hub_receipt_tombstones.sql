-- PLATFORM-SWEEP 25 (release 2.2; review R4, PS-FUNC-API-726; contract cs6-hub-receipt-2026-11-01.2): durable
-- evidence that a Channel Hub send was COMMITTED, across the deletion of its receipt. Pre-approved (owner 28 Oct,
-- A3). SENSITIVE: two triggers on an existing table (channel_hub_send_receipts, migration 2026-07-22); no existing
-- row, column, grant or RLS changes.
--
-- Why: deleting a message deletes its receipt (2026-09-13_protected_conversations.sql). A sender whose original
-- response was lost then saw "not received, safe to resend", and a resend would recreate the deleted text.
--
-- WHAT IT ADDS
--   channel_hub_send_receipt_tombstones  one row per deleted receipt: actor, Verse, action key, room, channel,
--       persona, when the receipt was made and when it went. No message id and no content.
--   channel_hub_receipt_tombstone_v1 (BEFORE DELETE ON channel_hub_send_receipts): writes the tombstone in the
--       deleting transaction, for every deletion path (a message deletion, a Verse cascade), EXCEPT an account in
--       its purge (account_deletion_requests.status = 'purging' for that user): nobody is left to ask, and the
--       deletion manifest purges that account's tombstones.
--   channel_hub_receipt_tombstone_guard_v1 (BEFORE INSERT ON channel_hub_send_receipts): a receipt for an action
--       that has a tombstone is refused (R4A04, channel_hub_send_committed_unavailable), so the send function's
--       whole transaction rolls back: a replay of a committed-then-deleted send never writes a message again.
--   Both triggers take one transaction advisory lock per (actor, Verse, action) BEFORE they read or write, so a
--   deletion and a concurrent replay are ordered: the replay waits, then sees the tombstone.
--
-- The lookup (verseArch/channelHub/send/sendReceiptLookup.js, contract .3) answers committed_unavailable from a
-- tombstone. Absence of a receipt, a tombstone and a held record is NOT proof the action never arrived (a receipt
-- deleted before this migration left nothing), so it answers unknown and never authorizes an exact replay.
-- Locks: SHARE ROW EXCLUSIVE on channel_hub_send_receipts while the triggers are created; lock_timeout 5s.
-- Rollback: ..._25_hub_receipt_tombstones.rollback.sql (lock-first; refuses once any tombstone exists).

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('public.channel_hub_send_receipt_tombstones') IS NOT NULL THEN
    RAISE EXCEPTION 'migration 25: channel_hub_send_receipt_tombstones already exists';
  END IF;
  IF to_regclass('public.channel_hub_send_receipts') IS NULL OR to_regclass('public.account_deletion_requests') IS NULL THEN
    RAISE EXCEPTION 'migration 25: channel_hub_send_receipts or account_deletion_requests is missing';
  END IF;
  IF (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'account_deletion_requests'
        AND column_name IN ('cleanup_user_id', 'status')) <> 2 THEN
    RAISE EXCEPTION 'migration 25: account_deletion_requests has no cleanup_user_id/status';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'migration 25: role service_role is missing';
  END IF;
END
$$;

CREATE TABLE public.channel_hub_send_receipt_tombstones (
  actor_user_id bigint NOT NULL,
  verse_id bigint NOT NULL,
  action_id uuid NOT NULL,
  room_id bigint NOT NULL,
  channel_id bigint NOT NULL,
  sender_subaccount_id bigint NOT NULL,
  receipt_created_at timestamptz NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (actor_user_id, verse_id, action_id)
);
COMMENT ON TABLE public.channel_hub_send_receipt_tombstones IS
  'PLATFORM-SWEEP 25: a committed Channel Hub send whose receipt was deleted. No message id, no content.';
ALTER TABLE public.channel_hub_send_receipt_tombstones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.channel_hub_send_receipt_tombstones FROM PUBLIC;
REVOKE ALL ON public.channel_hub_send_receipt_tombstones FROM anon, authenticated, service_role;
GRANT SELECT ON public.channel_hub_send_receipt_tombstones TO service_role;

CREATE FUNCTION public.channel_hub_receipt_lock_v1(p_actor bigint, p_verse bigint, p_action uuid)
RETURNS void LANGUAGE sql AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('channel_hub_receipt:' || p_actor || ':' || p_verse || ':' || p_action, 0))
$$;

CREATE FUNCTION public.channel_hub_receipt_tombstone_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.channel_hub_receipt_lock_v1(OLD.actor_user_id, OLD.verse_id, OLD.action_id);
  IF EXISTS (SELECT 1 FROM public.account_deletion_requests r
              WHERE r.cleanup_user_id = OLD.actor_user_id AND r.status = 'purging') THEN
    RETURN OLD;
  END IF;
  INSERT INTO public.channel_hub_send_receipt_tombstones
    (actor_user_id, verse_id, action_id, room_id, channel_id, sender_subaccount_id, receipt_created_at)
  VALUES (OLD.actor_user_id, OLD.verse_id, OLD.action_id, OLD.room_id, OLD.channel_id, OLD.sender_subaccount_id, OLD.created_at)
  ON CONFLICT DO NOTHING;
  RETURN OLD;
END $$;

CREATE FUNCTION public.channel_hub_receipt_tombstone_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.channel_hub_receipt_lock_v1(NEW.actor_user_id, NEW.verse_id, NEW.action_id);
  IF EXISTS (SELECT 1 FROM public.channel_hub_send_receipt_tombstones t
              WHERE t.actor_user_id = NEW.actor_user_id AND t.verse_id = NEW.verse_id AND t.action_id = NEW.action_id) THEN
    RAISE EXCEPTION 'channel_hub_send_committed_unavailable' USING ERRCODE = 'R4A04';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.channel_hub_receipt_lock_v1(bigint, bigint, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.channel_hub_receipt_tombstone_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.channel_hub_receipt_tombstone_guard_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.channel_hub_receipt_lock_v1(bigint, bigint, uuid) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.channel_hub_receipt_tombstone_v1() FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.channel_hub_receipt_tombstone_guard_v1() FROM anon, authenticated, service_role;

CREATE TRIGGER channel_hub_send_receipt_tombstone BEFORE DELETE ON public.channel_hub_send_receipts
  FOR EACH ROW EXECUTE FUNCTION public.channel_hub_receipt_tombstone_v1();
CREATE TRIGGER channel_hub_send_receipt_tombstone_guard BEFORE INSERT ON public.channel_hub_send_receipts
  FOR EACH ROW EXECUTE FUNCTION public.channel_hub_receipt_tombstone_guard_v1();

COMMIT;
