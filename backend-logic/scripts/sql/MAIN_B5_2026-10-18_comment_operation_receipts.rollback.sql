-- MAIN-B5 §1.4 rollback.
--
-- NOT NEEDED to roll the backend back to Railway 19ff295a: the old backend
-- never calls the v2 functions, never sends the new kinds, and inserts Profile
-- comments without operation columns (the trigger then records nothing). Use
-- this only to return the schema itself, and only while no receipt uses a new
-- kind. It never deletes a receipt or a comment: if any receipt carries a new
-- kind, or any Profile comment carries an operation id, it raises and changes
-- nothing, and the owner decides.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $b5_rollback$
DECLARE receipts bigint; keyed bigint;
BEGIN
  SELECT count(*) INTO receipts FROM public.client_operation_receipts
   WHERE kind IN ('main_comment_edit', 'profile_verse_comment', 'profile_verse_comment_edit');
  SELECT count(*) INTO keyed FROM public.profile_verse_comments WHERE client_operation_id IS NOT NULL;
  IF receipts > 0 OR keyed > 0 THEN
    RAISE EXCEPTION 'MAIN-B5 receipt rollback refused: % receipt(s) of new kinds, % keyed Profile comment(s); nothing changed', receipts, keyed;
  END IF;
END
$b5_rollback$;

DROP FUNCTION IF EXISTS public.mutate_owned_rora_comment_v2(bigint, bigint, bigint, text, text, uuid, text);
DROP FUNCTION IF EXISTS public.mutate_owned_profile_verse_comment_v2(bigint, bigint, bigint, text, text, uuid, text);
DROP TRIGGER IF EXISTS record_client_operation ON public.profile_verse_comments;
ALTER TABLE public.profile_verse_comments DROP COLUMN IF EXISTS client_request_hash, DROP COLUMN IF EXISTS client_operation_id;

ALTER TABLE public.client_operation_receipts DROP CONSTRAINT IF EXISTS client_operation_receipts_kind_check;
ALTER TABLE public.client_operation_receipts
  ADD CONSTRAINT client_operation_receipts_kind_check
  CHECK (kind = ANY (ARRAY['main_message', 'main_post', 'main_comment']));

COMMIT;
