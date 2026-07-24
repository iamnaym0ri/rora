-- Variant Layer Phase 4A-R4A — durable Channel Hub reliable-send receipt.
--
-- Additive, forward-only, and content-minimizing:
--   * one backend-only receipt row per (actor, Verse, action UUID);
--   * no message body, filename, URL, permission projection, or profile data;
--   * one SECURITY DEFINER wrapper atomically validates the relational authority
--     boundary, serializes a scoped action, inserts the canonical message, and
--     stores its replay receipt;
--   * no client/API role receives table access.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.channel_hub_send_receipts (
  actor_user_id bigint NOT NULL,
  verse_id bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  action_id uuid NOT NULL,
  request_fingerprint text NOT NULL
    CHECK (request_fingerprint ~ '^[0-9a-f]{64}$'),
  room_id bigint NOT NULL REFERENCES public.verse_chat_rooms(id) ON DELETE RESTRICT,
  channel_id bigint NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE RESTRICT,
  sender_subaccount_id bigint NOT NULL REFERENCES public.verse_sub_accounts(id) ON DELETE RESTRICT,
  message_id uuid NOT NULL REFERENCES public.verse_chat_messages(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (actor_user_id, verse_id, action_id),
  UNIQUE (message_id)
);

COMMENT ON TABLE public.channel_hub_send_receipts IS
  'R4A backend-only durable replay receipts; intentionally stores no message content or attachment URL.';
COMMENT ON COLUMN public.channel_hub_send_receipts.action_id IS
  'Client-generated UUID stable for one deliberate send action and every retry of that action.';
COMMENT ON COLUMN public.channel_hub_send_receipts.request_fingerprint IS
  'Server-derived SHA-256 over normalized target, sender, text, reply, message kind, and ordered attachments.';

CREATE INDEX IF NOT EXISTS channel_hub_send_receipts_target_idx
  ON public.channel_hub_send_receipts (verse_id, room_id, channel_id, created_at DESC);

ALTER TABLE public.channel_hub_send_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_hub_send_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.channel_hub_send_receipts FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.channel_hub_send_receipts FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.channel_hub_send_receipts FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.channel_hub_send_receipts FROM service_role';
  END IF;
END
$roles$;

CREATE OR REPLACE FUNCTION public.apply_channel_hub_message_send(
  p_actor_user_id bigint,
  p_verse_id bigint,
  p_room_id bigint,
  p_channel_id bigint,
  p_sender_subaccount_id bigint,
  p_action_id uuid,
  p_request_fingerprint text,
  p_content text,
  p_reply_to_message_id uuid DEFAULT NULL
)
RETURNS TABLE (
  message_id uuid,
  message_created_at timestamptz,
  replayed boolean,
  receipt_room_id bigint,
  receipt_channel_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_owner_user_id bigint;
  v_verse_type text;
  v_room_name text;
  v_room_private boolean;
  v_channel_slug text;
  v_write_policy text;
  v_posting_mode text;
  v_membership_role text;
  v_membership_subaccount_id bigint;
  v_role text;
  v_recipe_instance_id uuid;
  v_channel_recipe_instance_id uuid;
  v_channel_key text;
  v_message_id uuid;
  v_message_created_at timestamptz;
  v_existing public.channel_hub_send_receipts%ROWTYPE;
BEGIN
  IF p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_verse_id IS NULL OR p_verse_id <= 0
     OR p_room_id IS NULL OR p_room_id <= 0
     OR p_channel_id IS NULL OR p_channel_id <= 0
     OR p_sender_subaccount_id IS NULL OR p_sender_subaccount_id <= 0
     OR p_action_id IS NULL
     OR p_request_fingerprint IS NULL
     OR p_request_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_content IS NULL
     OR length(p_content) = 0
     OR length(p_content) > 2000 THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A03', MESSAGE = 'channel_hub_send_invalid';
  END IF;

  -- Repeat the relational half of the shared Node authority boundary before
  -- any receipt/message mutation. Unknown roles/policies fail closed.
  SELECT v.owner_user_id, v.template_key
    INTO v_owner_user_id, v_verse_type
    FROM public.verses v
   WHERE v.verse_id = p_verse_id
     AND v.status = 'active'
     AND COALESCE(v.is_predefined, false) = false;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  SELECT r.name, r.is_private
    INTO v_room_name, v_room_private
    FROM public.verse_chat_rooms r
   WHERE r.id = p_room_id
     AND r.verse_id = p_verse_id
     AND r.status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  SELECT c.slug, c.write_policy, c.posting_mode, c.recipe_instance_id
    INTO v_channel_slug, v_write_policy, v_posting_mode, v_channel_recipe_instance_id
    FROM public.verse_chat_channels c
   WHERE c.id = p_channel_id
     AND c.room_id = p_room_id
     AND c.verse_id = p_verse_id
     AND c.status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  SELECT ri.id
    INTO v_recipe_instance_id
    FROM public.verse_recipe_instances ri
   WHERE ri.verse_id = p_verse_id
     AND ri.recipe_key = 'channel_hub'
     AND ri.status = 'active';
  IF NOT FOUND
     OR (v_channel_recipe_instance_id IS NOT NULL
         AND v_channel_recipe_instance_id <> v_recipe_instance_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  SELECT m.role, m.subaccount_id
    INTO v_membership_role, v_membership_subaccount_id
    FROM public.verse_memberships m
   WHERE m.verse_id = p_verse_id
     AND m.user_id = p_actor_user_id
     AND m.status = 'active';
  IF NOT FOUND OR v_membership_subaccount_id IS NULL
     OR v_membership_subaccount_id <> p_sender_subaccount_id THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  IF v_owner_user_id = p_actor_user_id THEN
    v_role := 'owner';
  ELSIF lower(btrim(COALESCE(v_membership_role, ''))) IN ('mod', 'moderator') THEN
    v_role := 'mod';
  ELSIF lower(btrim(COALESCE(v_membership_role, ''))) = 'member' THEN
    v_role := 'member';
  ELSE
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.verse_sub_accounts s
     WHERE s.id = p_sender_subaccount_id
       AND s.user_id = p_actor_user_id
       AND s.verse_id = p_verse_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  IF v_room_private = true AND v_role <> 'owner' AND NOT EXISTS (
    SELECT 1
      FROM public.verse_chat_room_members rm
     WHERE rm.room_id = p_room_id
       AND rm.user_id = p_actor_user_id
       AND rm.status = 'active'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  IF v_role <> 'owner' AND (
    lower(btrim(COALESCE(v_posting_mode, ''))) = 'announcements'
    OR CASE lower(btrim(COALESCE(v_write_policy, '')))
         WHEN 'members' THEN v_role NOT IN ('member', 'mod')
         WHEN 'mod' THEN v_role <> 'mod'
         WHEN 'owner' THEN true
         ELSE true
       END
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  IF p_reply_to_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
      FROM public.verse_chat_messages reply
     WHERE reply.id = p_reply_to_message_id
       AND reply.room_id = p_room_id
       AND reply.channel_id = p_channel_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'R4A02', MESSAGE = 'channel_hub_send_authority_denied';
  END IF;

  -- Serialize the exact actor/Verse/action scope in PostgreSQL. This survives
  -- multiple Node instances and makes concurrent identical/conflicting calls
  -- wait for the first transaction before they inspect its durable receipt.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_actor_user_id::text || ':' || p_verse_id::text || ':' || p_action_id::text,
      0
    )
  );

  SELECT receipt.*
    INTO v_existing
    FROM public.channel_hub_send_receipts receipt
   WHERE receipt.actor_user_id = p_actor_user_id
     AND receipt.verse_id = p_verse_id
     AND receipt.action_id = p_action_id
   FOR UPDATE;

  IF FOUND THEN
    IF v_existing.request_fingerprint <> p_request_fingerprint THEN
      RAISE EXCEPTION USING ERRCODE = 'R4A01', MESSAGE = 'channel_hub_idempotency_conflict';
    END IF;
    RETURN QUERY SELECT
      v_existing.message_id,
      v_existing.created_at,
      true,
      v_existing.room_id,
      v_existing.channel_id;
    RETURN;
  END IF;

  v_channel_key := p_verse_id::text || ':'
    || lower(btrim(v_room_name)) || ':' || lower(btrim(v_channel_slug));

  INSERT INTO public.verse_chat_messages (
    verse_type,
    channel_key,
    room_id,
    channel_id,
    recipe_instance_id,
    sender_subaccount_id,
    content,
    reply_to_message_id,
    media_url,
    media_type
  ) VALUES (
    v_verse_type,
    v_channel_key,
    p_room_id,
    p_channel_id,
    v_recipe_instance_id,
    p_sender_subaccount_id,
    p_content,
    p_reply_to_message_id,
    NULL,
    NULL
  )
  RETURNING id, created_at INTO v_message_id, v_message_created_at;

  INSERT INTO public.channel_hub_send_receipts (
    actor_user_id,
    verse_id,
    action_id,
    request_fingerprint,
    room_id,
    channel_id,
    sender_subaccount_id,
    message_id,
    created_at
  ) VALUES (
    p_actor_user_id,
    p_verse_id,
    p_action_id,
    p_request_fingerprint,
    p_room_id,
    p_channel_id,
    p_sender_subaccount_id,
    v_message_id,
    v_message_created_at
  );

  RETURN QUERY SELECT
    v_message_id,
    v_message_created_at,
    false,
    p_room_id,
    p_channel_id;
END
$function$;

REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send(
  bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid
) FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid) FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid) FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid) FROM service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid) TO service_role';
  END IF;
END
$roles$;

COMMENT ON FUNCTION public.apply_channel_hub_message_send(
  bigint, bigint, bigint, bigint, bigint, uuid, text, text, uuid
) IS 'R4A service-role-only atomic Channel Hub text send and durable replay receipt.';

COMMIT;
