-- Rollback of PLATFORM-SWEEP migration 25 (Channel Hub receipt tombstones).
--
-- It REFUSES once any tombstone exists: a tombstone is the only evidence that a committed send's receipt was
-- deleted, and dropping it would make that send look "never received" (safe to resend) again. Before first use it
-- removes the two triggers, their functions and the empty table; channel_hub_send_receipts itself is unchanged.
--
-- Concurrency (the PS-SEC-DB-721/063 rule): both tables are locked before the guard reads, held until COMMIT, so a
-- deletion in flight finishes first (the guard then sees its tombstone and refuses) or the lock is not obtained
-- within lock_timeout and nothing changes.

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.channel_hub_send_receipts, public.channel_hub_send_receipt_tombstones IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.channel_hub_send_receipt_tombstones) THEN
    RAISE EXCEPTION 'migration 25 rollback: tombstones exist (committed sends whose receipts were deleted); keep migration 25';
  END IF;
END
$$;

DROP TRIGGER channel_hub_send_receipt_tombstone_guard ON public.channel_hub_send_receipts;
DROP TRIGGER channel_hub_send_receipt_tombstone ON public.channel_hub_send_receipts;
DROP FUNCTION public.channel_hub_receipt_tombstone_guard_v1();
DROP FUNCTION public.channel_hub_receipt_tombstone_v1();
DROP FUNCTION public.channel_hub_receipt_lock_v1(bigint, bigint, uuid);
DROP TABLE public.channel_hub_send_receipt_tombstones;

COMMIT;
