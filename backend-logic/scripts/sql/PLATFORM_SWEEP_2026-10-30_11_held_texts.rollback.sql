-- Rollback of PLATFORM-SWEEP 11 (data-preserving): refuses while any held text
-- or decision record exists (export or decide them first: a decision recorded
-- as not written relies on the write fence); otherwise drops the receipt-fence
-- triggers on the three receipt tables, the table, its indexes and the two
-- fence functions.
BEGIN;
SET LOCAL lock_timeout = '5s';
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
