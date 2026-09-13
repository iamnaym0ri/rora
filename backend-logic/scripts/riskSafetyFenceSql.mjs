// Additive follow-up: preserve applied A09 identity and every existing removal check.
export const safetyFenceSql=String.raw`
DO $patch$ DECLARE definition text; marker text:=' PERFORM touch_media_fence_v1(p_bucket,p_key);';
BEGIN
 definition:=pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure);
 IF position(marker IN definition)=0 OR position('media_safety_evidence_hold' IN definition)=0 THEN RAISE EXCEPTION 'media_hold_contract_drift'; END IF;
 definition:=replace(definition,marker,marker||chr(10)||' -- Recheck after the storage lock: a hold may have committed while waiting.'||chr(10)||
 ' IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;'||chr(10)||
 ' IF EXISTS(SELECT 1 FROM copyright_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_evidence_hold''; END IF;');
 EXECUTE definition;
END $patch$;
`;
