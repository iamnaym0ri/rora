-- VERSE-B6S2 W-2 rollback. Owner-run only, under the same grant as the migration.
--
-- Refuses (and changes nothing) once any message uses a second attachment or a
-- stage uses a slot above 0: narrowing the CHECKs then would orphan real rows.
-- The receipts column `attachment_stage_ids` is KEPT (data retention: it is the
-- record of which stages a multi-attachment message used); dropping it is a
-- separate, explicit owner decision.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM public.channel_hub_message_attachments WHERE ordinal > 0)
     OR EXISTS (SELECT 1 FROM public.channel_hub_attachment_stages WHERE ordinal > 0)
     OR EXISTS (SELECT 1 FROM public.channel_hub_send_receipts WHERE attachment_stage_ids IS NOT NULL) THEN
    RAISE EXCEPTION 'W-2 rollback refused: multi-attachment rows exist';
  END IF;
END
$guard$;
DROP FUNCTION IF EXISTS public.apply_channel_hub_message_send_v2(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid[], uuid, text);
DO $restore$
DECLARE
  spec record;
  def text;
BEGIN
  FOR spec IN SELECT * FROM (VALUES
    ('allocate_channel_hub_attachment_stage', 'OR p_ordinal NOT BETWEEN 0 AND 15 OR', 'OR p_ordinal <> 0 OR'),
    ('get_channel_hub_attachment_access_target', 'AND (r.attachment_stage_id=s.id OR s.id = ANY(coalesce(r.attachment_stage_ids, ''{}''::uuid[])))', 'AND r.attachment_stage_id=s.id')
  ) AS t(fn, new_token, old_token) LOOP
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p WHERE p.proname = spec.fn AND p.pronamespace = 'public'::regnamespace;
    IF def IS NOT NULL AND position(spec.new_token IN def) > 0 THEN
      EXECUTE replace(def, spec.new_token, spec.old_token);
    END IF;
  END LOOP;
END
$restore$;
ALTER TABLE public.channel_hub_send_receipts DROP CONSTRAINT IF EXISTS channel_hub_send_receipts_attachment_stage_ids_chk;
DROP FUNCTION IF EXISTS public.channel_hub_stage_ids_distinct(uuid[]);
ALTER TABLE public.channel_hub_attachment_stages DROP CONSTRAINT IF EXISTS channel_hub_attachment_stages_ordinal_slot_chk;
ALTER TABLE public.channel_hub_attachment_stages ADD CONSTRAINT channel_hub_attachment_stages_ordinal_check CHECK (ordinal = 0);
ALTER TABLE public.channel_hub_message_attachments DROP CONSTRAINT IF EXISTS channel_hub_message_attachments_ordinal_position_chk;
ALTER TABLE public.channel_hub_message_attachments ADD CONSTRAINT channel_hub_message_attachments_ordinal_check CHECK (ordinal = 0);
COMMIT;
