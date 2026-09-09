-- Additive anti-restoration metadata. No account or object is removed here.
BEGIN;
CREATE TABLE IF NOT EXISTS public.media_erasure_ledger (
 bucket text NOT NULL,object_key text NOT NULL,request_id bigint NOT NULL,
 removed_at timestamptz NOT NULL DEFAULT clock_timestamp(),review_after timestamptz NOT NULL DEFAULT clock_timestamp()+interval '90 days',
 PRIMARY KEY(bucket,object_key)
);
CREATE TABLE IF NOT EXISTS public.account_restore_restrictions (
 user_id bigint PRIMARY KEY,restoration_reference text NOT NULL,
 reason text NOT NULL CHECK(reason IN ('no_longer_present','restricted_at_restore')),
 captured_at timestamptz NOT NULL,review_after timestamptz NOT NULL,
 CHECK(review_after>captured_at)
);
ALTER TABLE media_erasure_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_restore_restrictions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_erasure_ledger,account_restore_restrictions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_erasure_ledger,account_restore_restrictions TO service_role;
CREATE OR REPLACE FUNCTION public.record_removed_media_v1(p_request bigint,p_token uuid,p_bucket text,p_key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint;
BEGIN
 SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE id=p_request AND claim_token=p_token AND status='purging' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 IF NOT EXISTS(SELECT 1 FROM owned_media_objects WHERE owner_user_id=uid AND bucket=p_bucket AND object_key=p_key)
 AND NOT EXISTS(SELECT 1 FROM verse_resources WHERE created_by_user_id=uid AND storage_bucket=p_bucket AND storage_object_key=p_key)
 THEN RAISE EXCEPTION 'media_outside_cleanup_claim'; END IF;
 INSERT INTO media_erasure_ledger(bucket,object_key,request_id) VALUES(p_bucket,p_key,p_request) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.record_removed_media_v1(bigint,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_removed_media_v1(bigint,uuid,text,text) TO service_role;
COMMIT;
