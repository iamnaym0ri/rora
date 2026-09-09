-- Durable CDN outbox using the account lifecycle's lease/token/step pattern.
-- One coalesced namespace avoids retaining private URLs, survives pointer
-- deletion, and covers historical signing keys and all query variants.
BEGIN;
CREATE TABLE IF NOT EXISTS public.media_cache_invalidation (
 scope text PRIMARY KEY CHECK(scope='media'), generation bigint NOT NULL DEFAULT 0,
 processed_generation bigint NOT NULL DEFAULT 0, claim_generation bigint,
 claim_token uuid, claimed_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 first_pass_at timestamptz, attempts integer NOT NULL DEFAULT 0,
 last_error_code text, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(processed_generation<=generation)
);
INSERT INTO media_cache_invalidation(scope) VALUES('media') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.media_removal_steps (
 kind text NOT NULL CHECK(kind IN ('account','main_thread','resource')),
 entity_id text NOT NULL CHECK(length(entity_id) BETWEEN 1 AND 100),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 purge_generation bigint, completed_at timestamptz,
 claim_token uuid, claimed_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, last_error_code text,
 PRIMARY KEY(kind,entity_id)
);
ALTER TABLE media_cache_invalidation ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_removal_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_cache_invalidation,media_removal_steps FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_cache_invalidation,media_removal_steps TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_media_invalidation_v1() RETURNS bigint
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=public AS $$
 UPDATE media_cache_invalidation SET generation=generation+1,updated_at=clock_timestamp()
 WHERE scope='media' RETURNING generation
$$;
CREATE OR REPLACE FUNCTION public.media_invalidation_trigger_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN PERFORM enqueue_media_invalidation_v1(); RETURN NULL; END $$;
-- Authority changes, including restrictions that do not delete a Storage key.
-- Statement triggers coalesce per transaction and capture the namespace even
-- when the last reference is removed. No URL/key is copied to a general log.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['owned_media_objects','media_delivery_reviews','media_trusted_origins','media_legacy_context_aliases','user_profiles','rora_main_settings',
 'rora_posts','verse_user_settings','verse_sub_accounts','verses','verse_memberships','user_blocks','friends',
 'account_deactivation_requests','account_deletion_requests','account_erasure_ledger','media_erasure_ledger','moderation_subject_state',
 'main_messages','main_message_participants','dm_messages','dm_members','verse_chat_messages',
 'verse_chat_memberships','verse_chat_rooms','verse_chat_room_members','verse_chat_channels',
 'verse_boards','verse_resources','verse_resource_links'] LOOP
  IF to_regclass('public.'||t) IS NULL THEN RAISE EXCEPTION 'media_authority_table_missing:%',t; END IF;
  EXECUTE format('CREATE TRIGGER media_cache_invalidation AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH STATEMENT EXECUTE FUNCTION media_invalidation_trigger_v1()',t);
 END LOOP;
END $$;

CREATE TRIGGER media_eligibility_invalidation AFTER UPDATE OF eligibility_review_required ON rora
 FOR EACH STATEMENT EXECUTE FUNCTION media_invalidation_trigger_v1();

CREATE OR REPLACE FUNCTION public.claim_media_invalidation_v1() RETURNS SETOF media_cache_invalidation
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_cache_invalidation;
BEGIN
 SELECT * INTO r FROM media_cache_invalidation WHERE scope='media' AND generation>processed_generation
 AND next_attempt_at<=clock_timestamp() AND (claimed_until IS NULL OR claimed_until<clock_timestamp()) FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE media_cache_invalidation SET claim_token=gen_random_uuid(),claimed_until=clock_timestamp()+interval '2 minutes',
 claim_generation=coalesce(claim_generation,generation),attempts=attempts+1
 WHERE scope='media' RETURNING * INTO r;
 RETURN NEXT r;
END $$;
CREATE OR REPLACE FUNCTION public.finish_media_invalidation_v1(p_token uuid,p_error text DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_cache_invalidation;
BEGIN
 SELECT * INTO r FROM media_cache_invalidation WHERE scope='media' AND claim_token=p_token AND claimed_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'media_claim_expired'; END IF;
 IF p_error IS NOT NULL THEN
  UPDATE media_cache_invalidation SET claim_token=NULL,claimed_until=NULL,last_error_code=CASE WHEN p_error='skipped_unconfigured' THEN p_error ELSE 'purge_failed' END,
   next_attempt_at=clock_timestamp()+interval '1 minute' WHERE scope='media'; RETURN 'retry_required';
 END IF;
 IF r.first_pass_at IS NULL THEN
  -- Cacheable origin streams are bounded to 30 seconds. A second purge after
  -- 60 seconds catches any fill already in flight at the first accepted purge.
  UPDATE media_cache_invalidation SET first_pass_at=clock_timestamp(),claim_token=NULL,claimed_until=NULL,last_error_code=NULL,
   next_attempt_at=clock_timestamp()+interval '60 seconds' WHERE scope='media'; RETURN 'draining';
 END IF;
 IF r.first_pass_at>clock_timestamp()-interval '60 seconds' THEN RAISE EXCEPTION 'media_drain_pending'; END IF;
 UPDATE media_cache_invalidation SET processed_generation=r.claim_generation,claim_generation=NULL,first_pass_at=NULL,
  claim_token=NULL,claimed_until=NULL,last_error_code=NULL,next_attempt_at=clock_timestamp() WHERE scope='media';
 RETURN 'purge_requests_accepted';
END $$;

CREATE OR REPLACE FUNCTION public.request_media_removal_v1(p_kind text,p_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_kind='main_thread' THEN
  PERFORM 1 FROM main_message_threads WHERE id=p_id::bigint FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=p_id::bigint AND closed_at IS NULL) THEN RAISE EXCEPTION 'thread_still_open'; END IF;
 ELSIF p_kind='resource' THEN
  IF NOT EXISTS(SELECT 1 FROM verse_resources WHERE id=p_id::uuid AND status='deleted') THEN RAISE EXCEPTION 'resource_not_deleted'; END IF;
 ELSIF p_kind='account' THEN
  IF NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE id=p_id::bigint AND status='purging') THEN RAISE EXCEPTION 'account_not_purging'; END IF;
 ELSE RAISE EXCEPTION 'media_removal_kind_invalid'; END IF;
 INSERT INTO media_removal_steps(kind,entity_id) VALUES(p_kind,p_id) ON CONFLICT DO NOTHING;
END $$;
-- Closing the final seat freezes that conversation for cleanup. An inbound
-- message or explicit reopen cannot race the last-seat cleanup after commit.
CREATE OR REPLACE FUNCTION public.guard_media_thread_removal_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM main_message_threads WHERE id=NEW.thread_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM media_removal_steps WHERE kind='main_thread' AND entity_id=NEW.thread_id::text) THEN RAISE EXCEPTION 'conversation_cleanup_pending'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_media_thread_removal BEFORE INSERT OR UPDATE ON main_message_participants
 FOR EACH ROW EXECUTE FUNCTION guard_media_thread_removal_v1();
CREATE TRIGGER guard_media_thread_removal BEFORE INSERT ON main_messages
 FOR EACH ROW EXECUTE FUNCTION guard_media_thread_removal_v1();
CREATE OR REPLACE FUNCTION public.queue_closed_thread_media_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.closed_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=NEW.thread_id AND closed_at IS NULL) THEN
  PERFORM request_media_removal_v1('main_thread',NEW.thread_id::text);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER queue_closed_thread_media AFTER UPDATE OF closed_at ON main_message_participants
 FOR EACH ROW EXECUTE FUNCTION queue_closed_thread_media_v1();
CREATE OR REPLACE FUNCTION public.queue_deleted_resource_media_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NEW.status='deleted' AND OLD.status IS DISTINCT FROM NEW.status THEN
 PERFORM request_media_removal_v1('resource',NEW.id::text); END IF; RETURN NEW; END $$;
CREATE TRIGGER queue_deleted_resource_media AFTER UPDATE OF status ON verse_resources
 FOR EACH ROW EXECUTE FUNCTION queue_deleted_resource_media_v1();

CREATE OR REPLACE FUNCTION public.media_removal_checkpoint_v1(p_kind text,p_id text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_removal_steps; g bigint;
BEGIN
 SELECT * INTO r FROM media_removal_steps WHERE kind=p_kind AND entity_id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'media_removal_not_recorded'; END IF;
 IF r.completed_at IS NOT NULL THEN RETURN true; END IF;
 IF r.purge_generation IS NULL THEN
  g:=enqueue_media_invalidation_v1();
  UPDATE media_removal_steps SET purge_generation=g WHERE kind=p_kind AND entity_id=p_id;
 ELSE g:=r.purge_generation; END IF;
 RETURN EXISTS(SELECT 1 FROM media_cache_invalidation WHERE scope='media' AND processed_generation>=g);
END $$;
CREATE OR REPLACE FUNCTION public.claim_media_removal_v1(p_kind text DEFAULT NULL,p_id text DEFAULT NULL)
RETURNS SETOF media_removal_steps LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_removal_steps;
BEGIN
 SELECT * INTO r FROM media_removal_steps WHERE completed_at IS NULL AND kind<>'account'
 AND (p_kind IS NULL OR kind=p_kind) AND (p_id IS NULL OR entity_id=p_id)
 AND next_attempt_at<=clock_timestamp() AND (claimed_until IS NULL OR claimed_until<clock_timestamp())
 ORDER BY requested_at LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE media_removal_steps SET claim_token=gen_random_uuid(),claimed_until=clock_timestamp()+interval '5 minutes',attempts=attempts+1
 WHERE kind=r.kind AND entity_id=r.entity_id RETURNING * INTO r; RETURN NEXT r;
END $$;
CREATE OR REPLACE FUNCTION public.finish_media_removal_v1(p_kind text,p_id text,p_token uuid,p_error text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_removal_steps;
BEGIN
 SELECT * INTO r FROM media_removal_steps WHERE kind=p_kind AND entity_id=p_id AND completed_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF p_kind='account' THEN
  IF NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE id=p_id::bigint AND claim_token=p_token AND status='purging' AND lease_until>clock_timestamp()) THEN RAISE EXCEPTION 'account_claim_expired'; END IF;
 ELSIF r.claim_token IS DISTINCT FROM p_token OR r.claimed_until<=clock_timestamp() THEN RAISE EXCEPTION 'media_claim_expired'; END IF;
 IF p_error IS NULL AND (r.purge_generation IS NULL OR NOT EXISTS(SELECT 1 FROM media_cache_invalidation WHERE processed_generation>=r.purge_generation)) THEN RAISE EXCEPTION 'media_purge_pending'; END IF;
 UPDATE media_removal_steps SET completed_at=CASE WHEN p_error IS NULL THEN clock_timestamp() ELSE NULL END,
 claim_token=NULL,claimed_until=NULL,next_attempt_at=clock_timestamp()+interval '1 minute',
 last_error_code=CASE WHEN p_error IS NULL THEN NULL WHEN p_error='media_purge_pending' THEN p_error ELSE 'media_cleanup_failed' END
 WHERE kind=p_kind AND entity_id=p_id;
END $$;
DO $$ DECLARE f record; BEGIN
 FOR f IN SELECT oid::regprocedure identity FROM pg_proc WHERE pronamespace='public'::regnamespace
 AND proname IN ('enqueue_media_invalidation_v1','media_invalidation_trigger_v1','claim_media_invalidation_v1','finish_media_invalidation_v1',
 'request_media_removal_v1','guard_media_thread_removal_v1','queue_closed_thread_media_v1','queue_deleted_resource_media_v1',
 'media_removal_checkpoint_v1','claim_media_removal_v1','finish_media_removal_v1') LOOP
 EXECUTE 'REVOKE ALL ON FUNCTION '||f.identity||' FROM PUBLIC,anon,authenticated';
 EXECUTE 'GRANT EXECUTE ON FUNCTION '||f.identity||' TO service_role';
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.prune_completed_media_removal_v1() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n bigint;
BEGIN DELETE FROM media_removal_steps WHERE completed_at<clock_timestamp()-interval '30 days'; GET DIAGNOSTICS n=ROW_COUNT; RETURN n; END $$;
REVOKE ALL ON FUNCTION prune_completed_media_removal_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION prune_completed_media_removal_v1() TO service_role;
-- Seed a purge obligation for the already-deployed historical response policy.
SELECT enqueue_media_invalidation_v1();
COMMIT;
