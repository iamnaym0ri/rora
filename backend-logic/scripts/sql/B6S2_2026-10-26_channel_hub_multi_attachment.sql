-- VERSE-B6S2 CP-08 W-2 — Channel Hub messages with up to five attachments.
--
-- Owner decision (24 Oct): "Up to 5 in one message", as in Main DMs. Owner
-- standing decision (25 Oct): all migration work pre-approved; additive first,
-- nothing data-destructive. Applied ONLY at release, under the owner's written grant, in the
-- server's direct session. Never through the relay.
--
-- PURPOSE
--   A message can carry 0–5 attachments, bound in the order the sender chose.
--   Each file is still staged alone, in its own slot (0–15) of one send action.
--
-- WHAT CHANGES (all additive or widening; no data is dropped or rewritten. The
--   two old `ordinal = 0` CHECKs are replaced by DROP CONSTRAINT + ADD, the
--   only DROP statements here)
--   1. channel_hub_attachment_stages: the `ordinal = 0` CHECK becomes
--      `ordinal BETWEEN 0 AND 15` (a slot within the action).
--   2. channel_hub_message_attachments: the `ordinal = 0` CHECK becomes
--      `ordinal BETWEEN 0 AND 4` (the position in the message).
--   3. channel_hub_send_receipts: new NULLABLE column `attachment_stage_ids
--      uuid[]` (the ordered stage list of a multi-attachment send). Existing
--      rows keep NULL and keep meaning exactly what they meant (their single
--      `attachment_stage_id`). No backfill. Its CHECK (NULL-safe, iMac
--      SR-C00-02): NULL, or 2–5 distinct non-NULL ids, 1-based, whose first is
--      the non-NULL legacy `attachment_stage_id`; helper
--      channel_hub_stage_ids_distinct(uuid[]) (immutable, no table access).
--   4. allocate_channel_hub_attachment_stage: accepts slots 0–15. Patched from
--      its LIVE definition by exact-token replacement (refuses on drift).
--   5. get_channel_hub_attachment_access_target: also serves a stage named in
--      the receipt's `attachment_stage_ids` (else attachments 2–5 would have
--      no byte access). Patched the same way.
--   6. NEW apply_channel_hub_message_send_v2(…, p_attachment_stage_ids uuid[]),
--      service_role only. The 12-argument apply_channel_hub_message_send is
--      NOT touched: old API builds, and every send with no attachment or one in
--      slot 0, keep using it. One attachment left in a slot above 0 (after
--      removing or replacing a file) goes to v2 (iMac SR-C00-01).
--
-- AFFECTED: the three tables above (constraint metadata and one new column), two
--   patched functions, one new function. Locks: brief ACCESS EXCLUSIVE on the
--   two tables while their CHECK is swapped; ADD CONSTRAINT … NOT VALID then
--   VALIDATE keeps the validating scan under SHARE UPDATE EXCLUSIVE. Every
--   existing row has ordinal 0, so validation cannot fail.
-- COMPATIBILITY: old clients send ≤ 1 attachment with slot 0 → unchanged path.
--   An API build without this migration refuses > 1 attachment by schema; an
--   API build WITH the new code but WITHOUT this migration answers a > 1 send
--   with 503 CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE (v2 absent) and a slot > 0
--   stage with the allocator's existing typed refusal. The client enables five
--   only after the live receipt (`CHANNEL_HUB_ATTACHMENT_RELEASE.maxFiles`).
-- VERIFY (owner-run, read-only, after applying): the two CHECK definitions; the
--   column; `pg_get_functiondef` of the two patched functions contains the new
--   tokens; v2 exists with EXECUTE for service_role only; a runtime read of
--   channel_hub_send_receipts(attachment_stage_ids) through the backend's own
--   identity (D-066-style, the column is new).
-- ROLLBACK: B6S2_2026-10-26_channel_hub_multi_attachment.rollback.sql — drops v2
--   and the helper,
--   restores the two function tokens and the `= 0` CHECKs ONLY if no row uses a
--   slot or position above 0 (else it refuses: rolling back would orphan real
--   messages); the column is left in place (data retention: it is the only
--   record of which stages a multi-attachment message used).
-- SENSITIVITY: constraint changes on existing tables (widening only) and two
--   patched SECURITY DEFINER functions. Pre-approved (owner, 25 Oct); listed in
--   the release proposal for the owner's grant.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ── 1 and 2: widen the ordinal CHECKs ────────────────────────────────────────
DO $widen$
DECLARE
  spec record;
  found_names text[];
BEGIN
  FOR spec IN SELECT * FROM (VALUES
    ('public.channel_hub_attachment_stages'::regclass, 'channel_hub_attachment_stages_ordinal_slot_chk', 'CHECK (ordinal BETWEEN 0 AND 15)'),
    ('public.channel_hub_message_attachments'::regclass, 'channel_hub_message_attachments_ordinal_position_chk', 'CHECK (ordinal BETWEEN 0 AND 4)')
  ) AS t(rel, new_name, new_def) LOOP
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = spec.rel AND conname = spec.new_name) THEN
      CONTINUE; -- already applied
    END IF;
    SELECT array_agg(conname) INTO found_names FROM pg_constraint
     WHERE conrelid = spec.rel AND contype = 'c'
       AND regexp_replace(pg_get_constraintdef(oid), '\s+', '', 'g') = 'CHECK((ordinal=0))';
    IF coalesce(array_length(found_names, 1), 0) <> 1 THEN
      RAISE EXCEPTION 'W-2 drift: expected exactly one CHECK (ordinal = 0) on %, found %', spec.rel, coalesce(found_names, '{}');
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', spec.rel, found_names[1]);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s NOT VALID', spec.rel, spec.new_name, spec.new_def);
    EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', spec.rel, spec.new_name);
  END LOOP;
END
$widen$;

-- ── 3: the ordered stage list on the receipt ─────────────────────────────────
ALTER TABLE public.channel_hub_send_receipts
  ADD COLUMN IF NOT EXISTS attachment_stage_ids uuid[] NULL;
-- Distinctness for the CHECK below (a CHECK can't hold a subquery). Pure: no
-- table access, the same answer for the same input.
CREATE OR REPLACE FUNCTION public.channel_hub_stage_ids_distinct(p_ids uuid[])
RETURNS boolean LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path = pg_catalog AS
$fn$ SELECT count(DISTINCT x) = cardinality(p_ids) FROM unnest(p_ids) AS x $fn$;
DO $col$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.channel_hub_send_receipts'::regclass
                  AND conname = 'channel_hub_send_receipts_attachment_stage_ids_chk') THEN
    -- A 0–1 attachment send keeps the column NULL. Otherwise: one dimension,
    -- 1-based, 2–5 entries, none NULL, all distinct, and a non-NULL legacy first
    -- id equal to the list's first. A CHECK passes on NULL (UNKNOWN), so every
    -- condition is NULL-safe and the whole is coalesced to false (iMac
    -- SR-C00-02: '{}', a duplicate pair and a NULL legacy id all passed before).
    ALTER TABLE public.channel_hub_send_receipts ADD CONSTRAINT channel_hub_send_receipts_attachment_stage_ids_chk
      CHECK (attachment_stage_ids IS NULL OR coalesce(
        cardinality(attachment_stage_ids) BETWEEN 2 AND 5
        AND array_ndims(attachment_stage_ids) = 1
        AND array_lower(attachment_stage_ids, 1) = 1
        AND array_position(attachment_stage_ids, NULL) IS NULL
        AND public.channel_hub_stage_ids_distinct(attachment_stage_ids)
        AND attachment_stage_id IS NOT NULL
        AND attachment_stage_id = attachment_stage_ids[1],
      false));
  END IF;
END
$col$;

-- ── 4 and 5: patch two live function definitions by exact token ──────────────
DO $patch$
DECLARE
  spec record;
  def text;
  occurrences int;
BEGIN
  FOR spec IN SELECT * FROM (VALUES
    ('public.allocate_channel_hub_attachment_stage'::text,
     'OR p_ordinal <> 0 OR',
     'OR p_ordinal NOT BETWEEN 0 AND 15 OR'),
    ('public.get_channel_hub_attachment_access_target'::text,
     'AND r.attachment_stage_id=s.id',
     'AND (r.attachment_stage_id=s.id OR s.id = ANY(coalesce(r.attachment_stage_ids, ''{}''::uuid[])))')
  ) AS t(fn, old_token, new_token) LOOP
    IF (SELECT count(*) FROM pg_proc p WHERE p.proname = split_part(spec.fn, '.', 2) AND p.pronamespace = 'public'::regnamespace) <> 1 THEN
      RAISE EXCEPTION 'W-2 drift: expected exactly one function %', spec.fn;
    END IF;
    SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p
     WHERE p.proname = split_part(spec.fn, '.', 2) AND p.pronamespace = 'public'::regnamespace;
    IF position(spec.new_token IN def) > 0 THEN CONTINUE; END IF; -- already applied
    occurrences := (length(def) - length(replace(def, spec.old_token, ''))) / length(spec.old_token);
    IF occurrences <> 1 THEN
      RAISE EXCEPTION 'W-2 drift: expected the token "%" once in %, found %', spec.old_token, spec.fn, occurrences;
    END IF;
    EXECUTE replace(def, spec.old_token, spec.new_token);
  END LOOP;
END
$patch$;

-- ── 6: the multi-attachment send (new; the 12-argument v1 is untouched) ──────
CREATE OR REPLACE FUNCTION public.apply_channel_hub_message_send_v2(
  p_actor_user_id bigint, p_verse_id bigint, p_room_id bigint, p_channel_id bigint, p_sender_subaccount_id bigint,
  p_action_id uuid, p_request_fingerprint text, p_content text,
  p_reply_to_message_id uuid DEFAULT NULL, p_attachment_stage_ids uuid[] DEFAULT '{}'::uuid[],
  p_message_id uuid DEFAULT NULL, p_content_enc text DEFAULT NULL)
RETURNS TABLE(message_id uuid, message_created_at timestamptz, replayed boolean, receipt_room_id bigint, receipt_channel_id bigint,
              attachment_id uuid, attachment_stage_id uuid, attachment_ordinal smallint, attachment_display_name text,
              attachment_media_class text, attachment_mime_type text, attachment_size_bytes bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $function$
DECLARE
  v_ids uuid[] := coalesce(p_attachment_stage_ids, '{}'::uuid[]);
  v_count int;
  v_verse_type text; v_room_name text; v_channel_slug text; v_recipe_instance_id uuid;
  v_channel_key text; v_message_id uuid; v_message_created_at timestamptz;
  v_existing public.channel_hub_send_receipts%ROWTYPE;
  v_existing_ids uuid[];
  v_stage public.channel_hub_attachment_stages%ROWTYPE;
  v_stages public.channel_hub_attachment_stages[] := '{}';
  v_position int;
BEGIN
  v_count := coalesce(array_length(v_ids, 1), 0);
  IF p_actor_user_id IS NULL OR p_actor_user_id <= 0 OR p_verse_id IS NULL OR p_verse_id <= 0
     OR p_room_id IS NULL OR p_room_id <= 0 OR p_channel_id IS NULL OR p_channel_id <= 0
     OR p_sender_subaccount_id IS NULL OR p_sender_subaccount_id <= 0 OR p_action_id IS NULL
     OR p_request_fingerprint IS NULL OR p_request_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_content IS NULL OR length(p_content) > 2000
     OR (p_content_enc IS NOT NULL AND (length(p_content_enc) > 16384 OR p_content_enc !~ '^v1\.verse_chat_message\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'))
     OR v_count > 5
     OR array_position(v_ids, NULL) IS NOT NULL
     OR (SELECT count(DISTINCT x) FROM unnest(v_ids) x) <> v_count
     OR (length(p_content)=0 AND p_content_enc IS NULL AND v_count = 0) THEN
    RAISE EXCEPTION USING ERRCODE='R4A03', MESSAGE='channel_hub_send_invalid';
  END IF;

  v_recipe_instance_id := public.assert_channel_hub_attachment_write_authority(
    p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id
  );
  IF p_reply_to_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.verse_chat_messages reply
     WHERE reply.id=p_reply_to_message_id AND reply.room_id=p_room_id AND reply.channel_id=p_channel_id
  ) THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_send_authority_denied'; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_actor_user_id::text || ':' || p_verse_id::text || ':' || p_action_id::text,0
  ));
  SELECT r.* INTO v_existing FROM public.channel_hub_send_receipts r
   WHERE r.actor_user_id=p_actor_user_id AND r.verse_id=p_verse_id AND r.action_id=p_action_id FOR UPDATE;
  IF FOUND THEN
    -- The same action replays only with the same intent and the same ordered
    -- stage list, whichever function committed it.
    v_existing_ids := coalesce(v_existing.attachment_stage_ids,
      CASE WHEN v_existing.attachment_stage_id IS NULL THEN '{}'::uuid[] ELSE ARRAY[v_existing.attachment_stage_id] END);
    IF v_existing.request_fingerprint <> p_request_fingerprint OR v_existing_ids IS DISTINCT FROM v_ids THEN
      RAISE EXCEPTION USING ERRCODE='R4A01', MESSAGE='channel_hub_idempotency_conflict';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.channel_hub_message_attachments a WHERE a.message_id=v_existing.message_id) THEN
      RETURN QUERY SELECT v_existing.message_id,v_existing.created_at,true,v_existing.room_id,v_existing.channel_id,
        NULL::uuid,NULL::uuid,NULL::smallint,NULL::text,NULL::text,NULL::text,NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT v_existing.message_id,v_existing.created_at,true,v_existing.room_id,v_existing.channel_id,
      a.id,a.stage_id,a.ordinal,a.display_name,a.media_class,a.mime_type,a.size_bytes
      FROM public.channel_hub_message_attachments a WHERE a.message_id=v_existing.message_id ORDER BY a.ordinal;
    RETURN;
  END IF;

  -- Every stage: this actor, Verse, room, channel, sender and action; verified,
  -- unexpired and uncommitted. Locked in array order (one action's stages only,
  -- already serialized by the advisory lock above).
  FOR v_position IN 1..v_count LOOP
    SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s
     WHERE s.id=v_ids[v_position] AND s.actor_user_id=p_actor_user_id AND s.verse_id=p_verse_id
       AND s.room_id=p_room_id AND s.channel_id=p_channel_id AND s.sender_subaccount_id=p_sender_subaccount_id
       AND s.action_id=p_action_id AND s.ordinal BETWEEN 0 AND 15 FOR UPDATE;
    IF NOT FOUND OR v_stage.status <> 'verified' OR v_stage.expires_at <= clock_timestamp()
       OR v_stage.committed_message_id IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable';
    END IF;
    v_stages := v_stages || v_stage;
  END LOOP;

  SELECT v.template_key INTO v_verse_type FROM public.verses v WHERE v.verse_id=p_verse_id;
  SELECT r.name INTO v_room_name FROM public.verse_chat_rooms r WHERE r.id=p_room_id;
  SELECT c.slug INTO v_channel_slug FROM public.verse_chat_channels c WHERE c.id=p_channel_id;
  v_channel_key := p_verse_id::text || ':' || lower(btrim(v_room_name)) || ':' || lower(btrim(v_channel_slug));

  INSERT INTO public.verse_chat_messages (
    id,verse_type,channel_key,room_id,channel_id,recipe_instance_id,sender_subaccount_id,
    content,content_enc,reply_to_message_id,media_url,media_type
  ) VALUES (
    coalesce(p_message_id, gen_random_uuid()),v_verse_type,v_channel_key,p_room_id,p_channel_id,v_recipe_instance_id,p_sender_subaccount_id,
    p_content,p_content_enc,p_reply_to_message_id,NULL,NULL
  ) RETURNING id,created_at INTO v_message_id,v_message_created_at;

  -- `attachment_stage_id` keeps the first stage (its unique index and the v1
  -- reader keep working); the list is stored only for 2–5 attachments.
  INSERT INTO public.channel_hub_send_receipts (
    actor_user_id,verse_id,action_id,request_fingerprint,room_id,channel_id,
    sender_subaccount_id,message_id,created_at,attachment_stage_id,attachment_stage_ids
  ) VALUES (
    p_actor_user_id,p_verse_id,p_action_id,p_request_fingerprint,p_room_id,p_channel_id,
    p_sender_subaccount_id,v_message_id,v_message_created_at,
    CASE WHEN v_count > 0 THEN v_ids[1] END, CASE WHEN v_count > 1 THEN v_ids END
  );

  FOR v_position IN 1..v_count LOOP
    v_stage := v_stages[v_position];
    INSERT INTO public.channel_hub_message_attachments (
      message_id,stage_id,ordinal,display_name,media_class,mime_type,size_bytes,sha256
    ) VALUES (
      v_message_id,v_stage.id,(v_position - 1)::smallint,v_stage.display_name,v_stage.media_class,
      v_stage.mime_type,v_stage.size_bytes,v_stage.sha256
    );
    UPDATE public.channel_hub_attachment_stages SET
      status='committed',committed_message_id=v_message_id,updated_at=clock_timestamp(),
      cleanup_lease_token=NULL,cleanup_lease_until=NULL,cleanup_next_attempt_at=NULL
     WHERE id=v_stage.id;
  END LOOP;

  IF v_count = 0 THEN
    RETURN QUERY SELECT v_message_id,v_message_created_at,false,p_room_id,p_channel_id,
      NULL::uuid,NULL::uuid,NULL::smallint,NULL::text,NULL::text,NULL::text,NULL::bigint;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_message_id,v_message_created_at,false,p_room_id,p_channel_id,
    a.id,a.stage_id,a.ordinal,a.display_name,a.media_class,a.mime_type,a.size_bytes
    FROM public.channel_hub_message_attachments a WHERE a.message_id=v_message_id ORDER BY a.ordinal;
END
$function$;
REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send_v2(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid[], uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_channel_hub_message_send_v2(bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid, uuid[], uuid, text) TO service_role;

COMMIT;
