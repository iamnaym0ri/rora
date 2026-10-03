-- Track B, Phase 8B round 2: media invalidation closure.
--
-- Four narrow changes to the existing media cache invalidation machinery
-- (2026-09-08_media_cache_cutover.sql and its successors). Nothing here changes
-- who may see what; it changes when the edge is told to forget, and what the
-- delivery-progress receipt and the runtime readiness check claim.
--
-- ─── 1. media_content_restrictions now invalidates ──────────────────────────
--
-- The mature/prohibited byte fence (TRACK_B_2026-09-23_media_content_
-- restrictions.sql) had no invalidation trigger. The origin refuses a fenced
-- object at once, but a copy the edge cached while it was unrestricted stayed
-- servable until its own s-maxage ran out (300 s; 3,600 s for a versioned
-- URL). The create/update paths happened to rewrite the post in the same flow;
-- the reconcile script and any future writer of the fence alone did not. The
-- table now carries the same row trigger as the other authority tables, and an
-- INSERT here counts (a new fence is exactly the event that must purge).
--
-- ─── 2. A read mark is not a media authority change ────────────────────────
--
-- `main_message_participants.last_read_at` and `dm_members.last_read_at` were
-- not in the trigger's ignored fields, so every conversation read and every
-- Look Into read enqueued a full purge of the media namespace and advanced the
-- generation the delivery-progress receipts follow. A read changes no media
-- authority (membership, closure and joining do, and still count).
--
-- ─── 3. Delivery-progress receipts belong to the request that caused them ──
--
-- The receipt used to compare the global generation before and after any
-- mutation, so an unrelated read or heartbeat that overlapped anyone's media
-- change got a receipt and polled for a whole two-pass drain (8B: 19 polls in
-- a quiet minute on Android, 16 over ~80 s on the iPhone). The backend now
-- tags every PostgREST call it makes while serving one HTTP request with an
-- opaque request id (header `x-rora-request-id`), the enqueue records the
-- generation it produced against that id, and the HTTP layer asks for exactly
-- that generation (`media_request_generation_v1`, which consumes the row).
-- A request whose own transactions enqueued nothing gets no receipt. Rows are
-- opaque (no user id, no object), consumed on read, and pruned after 15
-- minutes, the receipt's own lifetime.
--
-- ─── 4. Readiness tells the truth ──────────────────────────────────────────
--
-- `media_cache_runtime_ready_v1()` was `SELECT true`. It is what the media
-- gateway and the cleanup scheduler ask before serving or purging. It now
-- reports ready only when the invalidation queue row exists, the functions the
-- gateway and worker call exist, and every authority table carries an enabled
-- invalidation trigger; `media_cache_runtime_missing_v1()` names what is
-- missing, for preflight and operators. The migration refuses to commit if
-- the result would not be ready, so applying it cannot take media down.
--
-- Inventories: `media_invalidation_requests` holds no user identifier or
-- content (request id + generation + timestamp), so it is outside the deletion
-- manifest; its retention is 15 minutes, enforced by the lookup function.
-- Grants follow the existing media functions: service_role only.
--
-- Rollback (if ever needed): restore the previous definitions recorded in the
-- round-2 evidence (`media_authority_change_v2`, `enqueue_media_invalidation_
-- v1`, `media_cache_runtime_ready_v1`), drop trigger `media_cache_invalidation`
-- on media_content_restrictions, drop the two new functions and the table. The
-- previous code tolerates their absence (it never calls them).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_media_invalidation_closure.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1 + 2. The authority trigger function: read marks ignored; a new fence counts.
CREATE OR REPLACE FUNCTION public.media_authority_change_v2()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ignore_fields text[]:=ARRAY['updated_at','last_active_at','last_accessed_at','like_count','comment_count','share_count','view_count','save_count','last_read_at'];
BEGIN
 IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) THEN RETURN NULL; END IF;
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ignore_fields) IS NOT DISTINCT FROM (to_jsonb(OLD)-ignore_fields) THEN RETURN NULL; END IF;
 IF TG_OP='INSERT' AND TG_TABLE_NAME NOT IN ('moderation_subject_state','account_deactivation_requests','account_deletion_requests',
  'account_erasure_ledger','media_erasure_ledger','user_profiles','rora_main_settings','verse_user_settings','media_delivery_reviews',
  'media_content_restrictions') THEN RETURN NULL; END IF;
 PERFORM enqueue_media_invalidation_v1();RETURN NULL;
END $function$;

DROP TRIGGER IF EXISTS media_cache_invalidation ON public.media_content_restrictions;
CREATE TRIGGER media_cache_invalidation
  AFTER INSERT OR DELETE OR UPDATE ON public.media_content_restrictions
  FOR EACH ROW EXECUTE FUNCTION public.media_authority_change_v2();

-- 3. Receipts attributed to the request that caused them.
CREATE TABLE IF NOT EXISTS public.media_invalidation_requests (
  request_id  text        PRIMARY KEY CHECK (request_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  generation  bigint      NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS media_invalidation_requests_recorded_idx
  ON public.media_invalidation_requests (recorded_at);
COMMENT ON TABLE public.media_invalidation_requests IS
  'Which media invalidation generation one backend HTTP request caused, for its delivery-progress receipt. Opaque request id only; consumed on read; pruned after 15 minutes.';
ALTER TABLE public.media_invalidation_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_invalidation_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_invalidation_requests TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_media_invalidation_v1()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE g bigint; rid text;
BEGIN
 UPDATE media_cache_invalidation SET generation=generation+1,updated_at=clock_timestamp()
 WHERE scope='media' RETURNING generation INTO g;
 -- Attribution is a courtesy to the receipt and must never fail the write
 -- that is being invalidated: any problem here is swallowed.
 BEGIN
  rid := nullif(current_setting('request.headers', true), '')::json->>'x-rora-request-id';
  IF g IS NOT NULL AND rid ~ '^[A-Za-z0-9_-]{16,64}$' THEN
   INSERT INTO media_invalidation_requests(request_id, generation) VALUES (rid, g)
   ON CONFLICT (request_id) DO UPDATE
     SET generation = greatest(media_invalidation_requests.generation, excluded.generation),
         recorded_at = clock_timestamp();
  END IF;
 EXCEPTION WHEN OTHERS THEN NULL;
 END;
 RETURN g;
END $function$;

CREATE OR REPLACE FUNCTION public.media_request_generation_v1(p_request_id text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE g bigint;
BEGIN
 DELETE FROM media_invalidation_requests WHERE recorded_at < clock_timestamp() - interval '15 minutes';
 DELETE FROM media_invalidation_requests WHERE request_id = p_request_id RETURNING generation INTO g;
 RETURN g;
END $function$;
REVOKE ALL ON FUNCTION public.media_request_generation_v1(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_request_generation_v1(text) TO service_role;

-- 4. Readiness that means something.
CREATE OR REPLACE FUNCTION public.media_cache_runtime_missing_v1()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(array_agg(missing ORDER BY missing), ARRAY[]::text[]) FROM (
  SELECT 'queue:media' AS missing
   WHERE NOT EXISTS (SELECT 1 FROM media_cache_invalidation WHERE scope = 'media')
  UNION ALL
  SELECT 'function:' || f FROM unnest(ARRAY[
    'enqueue_media_invalidation_v1','claim_media_invalidation_v1','finish_media_invalidation_v1',
    'media_delivery_generation_v1','media_delivery_progress_v1','media_request_generation_v1',
    'authorize_owned_media','authorize_owned_media_v4','authorize_public_resource_media','media_public_cache_window_v2',
    'media_authority_change_v2','media_invalidation_trigger_v1']) f
   WHERE NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'public' AND p.proname = f)
  UNION ALL
  SELECT 'trigger:' || t FROM unnest(ARRAY[
    'account_deactivation_requests','account_deletion_requests','account_erasure_ledger','dm_members','dm_messages',
    'friends','main_message_participants','main_messages','media_content_restrictions','media_delivery_reviews',
    'media_erasure_ledger','media_legacy_context_aliases','media_trusted_origins','moderation_subject_state',
    'owned_media_objects','rora','rora_main_settings','rora_posts','user_blocks','user_profiles','verse_boards',
    'verse_chat_channels','verse_chat_memberships','verse_chat_messages','verse_chat_room_members','verse_chat_rooms',
    'verse_memberships','verse_resource_links','verse_resources','verse_sub_accounts','verse_user_settings','verses']) t
   WHERE NOT EXISTS (SELECT 1 FROM pg_trigger tr JOIN pg_proc fn ON fn.oid = tr.tgfoid
                     WHERE tr.tgrelid = to_regclass('public.' || t) AND NOT tr.tgisinternal AND tr.tgenabled <> 'D'
                       AND fn.proname IN ('media_authority_change_v2', 'media_invalidation_trigger_v1'))
 ) gaps
$function$;
REVOKE ALL ON FUNCTION public.media_cache_runtime_missing_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_cache_runtime_missing_v1() TO service_role;

CREATE OR REPLACE FUNCTION public.media_cache_runtime_ready_v1()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT cardinality(public.media_cache_runtime_missing_v1()) = 0 $function$;
REVOKE ALL ON FUNCTION public.media_cache_runtime_ready_v1() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_cache_runtime_ready_v1() TO service_role;

-- Applying this must never take media down: refuse to commit unless ready.
DO $$
BEGIN
  IF NOT public.media_cache_runtime_ready_v1() THEN
    RAISE EXCEPTION 'media runtime would not be ready; missing: %', public.media_cache_runtime_missing_v1();
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
