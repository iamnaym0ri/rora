-- Media safety 10: operation identity and cancellation (contract §3.7).
--
-- A client that lost a send's response may cancel the operation. Cancel and
-- commit must serialize, including against a request already in flight:
--   * client_operation_tombstones(user_id, kind, operation_id, cancelled_at, reason),
--     primary key (user_id, kind, operation_id).
--   * One lock for both sides:
--       pg_advisory_xact_lock(hashtextextended('client-op:'||user||':'||kind||':'||op, 0))
--     taken by cancel_client_operation_v1, by a new BEFORE INSERT guard on
--     main_messages (first trigger, refuses before any media work), and by
--     record_client_operation_v1 (the receipt trigger on main_messages,
--     rora_posts and rora_comments) before it writes the receipt.
--   * An insert in flight holds the lock until its transaction ends, so a
--     cancel waits for it: if it committed, cancel reports `committed` and the
--     message id (it never deletes the message: withdrawal is the separate owner
--     delete); if it rolled back, cancel writes the tombstone.
--   * A cancel that wins writes the tombstone; every later insert of that
--     operation fails with SQLSTATE RMS10, message `operation_cancelled`.
--
--   cancel_client_operation_v1(p_user bigint, p_kind text, p_operation uuid, p_reason text = 'client_cancelled')
--     -> TABLE(state text, result_id bigint, cancelled_at timestamptz)
--        state: 'committed' (result_id = the message/post/comment id) | 'cancelled'
--
-- Access: RLS on the new table; service_role SELECT (the API reads it); writes via the function.
-- Rollback: MEDIA_SAFETY_2026-10-06_10_operation_cancellation.rollback.sql (restores production's record_client_operation_v1 exactly).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.client_operation_tombstones (
  user_id bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN ('main_message','main_post','main_comment')),
  operation_id uuid NOT NULL,
  cancelled_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  reason text CHECK (reason IS NULL OR length(reason) <= 80),
  CONSTRAINT client_operation_tombstones_pkey PRIMARY KEY (user_id, kind, operation_id)
);
CREATE INDEX IF NOT EXISTS client_operation_tombstones_retention ON public.client_operation_tombstones (cancelled_at);
ALTER TABLE public.client_operation_tombstones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.client_operation_tombstones FROM PUBLIC;
REVOKE ALL ON TABLE public.client_operation_tombstones FROM anon, authenticated;
GRANT SELECT ON TABLE public.client_operation_tombstones TO service_role;

CREATE OR REPLACE FUNCTION public.cancel_client_operation_v1(p_user bigint, p_kind text, p_operation uuid, p_reason text DEFAULT 'client_cancelled')
 RETURNS TABLE(state text, result_id bigint, cancelled_at timestamptz)
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE committed_id bigint; at timestamptz;
BEGIN
  IF p_user IS NULL OR p_user <= 0 OR p_operation IS NULL OR p_kind IS NULL OR p_kind NOT IN ('main_message','main_post','main_comment') THEN
    RAISE EXCEPTION 'invalid_operation_reference';
  END IF;
  -- Waits for an insert of this operation that is still in flight.
  PERFORM pg_advisory_xact_lock(hashtextextended('client-op:' || p_user::text || ':' || p_kind || ':' || p_operation::text, 0));
  -- A fresh statement after the wait: it sees that insert's receipt if it committed.
  SELECT r.result_id INTO committed_id FROM public.client_operation_receipts r
   WHERE r.user_id = p_user AND r.kind = p_kind AND r.operation_id = p_operation;
  IF committed_id IS NOT NULL THEN
    RETURN QUERY SELECT 'committed'::text, committed_id, NULL::timestamptz;
    RETURN;
  END IF;
  INSERT INTO public.client_operation_tombstones (user_id, kind, operation_id, reason)
  VALUES (p_user, p_kind, p_operation, left(coalesce(p_reason, 'client_cancelled'), 80))
  ON CONFLICT (user_id, kind, operation_id) DO NOTHING;
  SELECT t.cancelled_at INTO at FROM public.client_operation_tombstones t
   WHERE t.user_id = p_user AND t.kind = p_kind AND t.operation_id = p_operation;
  RETURN QUERY SELECT 'cancelled'::text, NULL::bigint, at;
END $$;

-- BEFORE INSERT on main_messages: refuse a cancelled operation before anything else runs.
CREATE OR REPLACE FUNCTION public.client_operation_guard_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE uid bigint;
BEGIN
  IF NEW.client_operation_id IS NULL THEN RETURN NEW; END IF;
  uid := (to_jsonb(NEW) ->> TG_ARGV[1])::bigint;
  PERFORM pg_advisory_xact_lock(hashtextextended('client-op:' || uid::text || ':' || TG_ARGV[0] || ':' || NEW.client_operation_id::text, 0));
  IF EXISTS (SELECT 1 FROM public.client_operation_tombstones t
              WHERE t.user_id = uid AND t.kind = TG_ARGV[0] AND t.operation_id = NEW.client_operation_id) THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS10', MESSAGE = 'operation_cancelled';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.record_client_operation_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
declare row_value jsonb:=to_jsonb(new); uid bigint; begin
  if new.client_operation_id is not null then
    if new.client_request_hash is null or length(new.client_request_hash)<32 then raise exception 'operation fingerprint required'; end if;
    uid:=(row_value->>TG_ARGV[1])::bigint;
    -- media safety §3.7: the receipt and a cancel serialize on one lock; a
    -- tombstone written first refuses the insert.
    perform pg_advisory_xact_lock(hashtextextended('client-op:'||uid::text||':'||TG_ARGV[0]||':'||new.client_operation_id::text,0));
    if exists(select 1 from public.client_operation_tombstones t
      where t.user_id=uid and t.kind=TG_ARGV[0] and t.operation_id=new.client_operation_id) then
      raise exception using errcode='RMS10', message='operation_cancelled';
    end if;
    insert into public.client_operation_receipts(user_id,kind,operation_id,request_hash,result_id)
      values(uid,TG_ARGV[0],new.client_operation_id,new.client_request_hash,new.id);
  end if;
  return new;
end $$;

REVOKE ALL ON FUNCTION public.cancel_client_operation_v1(bigint, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_client_operation_v1(bigint, text, uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.client_operation_guard_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_client_operation_v1() FROM PUBLIC, anon, authenticated;

-- First BEFORE INSERT trigger on main_messages ("a_c" sorts before "a_m").
DROP TRIGGER IF EXISTS a_client_operation_guard ON public.main_messages;
CREATE TRIGGER a_client_operation_guard BEFORE INSERT ON public.main_messages
  FOR EACH ROW EXECUTE FUNCTION public.client_operation_guard_v1('main_message', 'sender_id');

COMMIT;
