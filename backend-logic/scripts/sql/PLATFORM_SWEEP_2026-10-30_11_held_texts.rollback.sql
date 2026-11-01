-- Rollback of PLATFORM-SWEEP 11 (data-preserving): refuses while any held text
-- or decision record exists (export or decide them first: a decision recorded
-- as not written relies on the write fence); otherwise drops the receipt-fence
-- triggers on the three receipt tables, the table, its indexes and the two
-- fence functions.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
-- PS-SEC-DB-063 lock-first: begin
-- Every table the guard below reads is locked ACCESS EXCLUSIVE first and held until COMMIT, so a write
-- still in flight must finish before the guard reads (it then sees the row and refuses), or the lock is
-- not obtained within lock_timeout and nothing changes. READ COMMITTED (forced above) gives the guard a
-- fresh snapshot after the locks are held. A table that is absent is skipped, as the guard skips it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.held_texts'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
DO $$
BEGIN
  IF to_regclass('public.held_texts') IS NOT NULL AND EXISTS (SELECT 1 FROM public.held_texts) THEN
    RAISE EXCEPTION 'held_texts has rows: decide or export them before rolling back';
  END IF;
END $$;
DO $$
BEGIN
  IF to_regclass('public.client_operation_receipts') IS NOT NULL THEN EXECUTE 'DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.client_operation_receipts'; END IF;
  IF to_regclass('public.verse_dm_operation_receipts') IS NOT NULL THEN EXECUTE 'DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.verse_dm_operation_receipts'; END IF;
  IF to_regclass('public.channel_hub_send_receipts') IS NOT NULL THEN EXECUTE 'DROP TRIGGER IF EXISTS held_text_receipt_fence ON public.channel_hub_send_receipts'; END IF;
END $$;
DROP TABLE IF EXISTS public.held_texts;
DROP FUNCTION IF EXISTS public.held_text_receipt_fence_v1();
DROP FUNCTION IF EXISTS public.held_text_decision_fence_v1();
COMMIT;
