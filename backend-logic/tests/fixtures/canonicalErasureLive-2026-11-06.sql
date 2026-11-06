-- Exact live guard/finalizer code captured READ ONLY on 6 Nov 2026; no data.
CREATE OR REPLACE FUNCTION public.finalize_deleted_owner_verses(p_user_id bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status='purging') THEN
   RAISE EXCEPTION 'purge_not_claimed';
 END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 DELETE FROM profile_verse_publications WHERE owner_user_id=p_user_id;
 UPDATE verses SET owner_user_id=NULL,status='archived',builder_config='{}',compiled_payload='{}',governance='{}' WHERE owner_user_id=p_user_id AND NOT is_predefined;
 GET DIAGNOSTICS n=ROW_COUNT;
 UPDATE verse_dormancy_records SET owner_user_id=NULL,resolved_at=clock_timestamp(),resolution='owner_deleted'
 WHERE owner_user_id=p_user_id AND lifecycle_kind='deletion' AND resolved_at IS NULL;
 RETURN n;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.variant_config_guard_builder_config()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  -- Only a real change to builder_config on a CANONICAL verse is rejected.
  IF NEW.builder_config IS DISTINCT FROM OLD.builder_config THEN
    IF EXISTS (
      SELECT 1 FROM public.verse_configs
       WHERE verse_id = NEW.verse_id AND config_authority = 'canonical'
    ) THEN
      RAISE EXCEPTION 'builder_config is frozen for canonical verses (config authority = canonical)'
        USING ERRCODE = 'VL018';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$
;
CREATE OR REPLACE FUNCTION public.variant_config_reject_mutation()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  RAISE EXCEPTION 'append_only: % is not permitted on % (Config Core history is immutable)',
    TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'VL099';
END;
$function$
;
