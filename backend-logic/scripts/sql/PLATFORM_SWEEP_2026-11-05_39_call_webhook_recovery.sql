-- PS-FUNC-API-744: receipt != completion. Apply after 38, before the API.
-- Sensitive call termination; additive, no backfill or table grant/RLS changes.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.call_webhook_events IN ACCESS EXCLUSIVE MODE;
ALTER TABLE public.call_webhook_events ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;
CREATE INDEX IF NOT EXISTS call_webhooks_pending_v2
  ON public.call_webhook_events(next_attempt_at NULLS FIRST,id)
  WHERE provider='livekit' AND processed=false;

CREATE OR REPLACE FUNCTION public.process_call_webhook_v2(p_event_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE e public.call_webhook_events%ROWTYPE; s public.call_sessions%ROWTYPE;
  room_name text; identity_text text; identity_id bigint; t timestamptz;
BEGIN
  SELECT * INTO e FROM public.call_webhook_events
    WHERE provider='livekit' AND event_id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF e.processed THEN RETURN true; END IF;
  room_name := e.payload->'room'->>'name';
  IF room_name IS NOT NULL AND e.event_type IN ('room_finished','participant_disconnected') THEN
    SELECT * INTO s FROM public.call_sessions
      WHERE provider='livekit' AND provider_room_id=room_name AND status IN ('waiting','active')
      ORDER BY id DESC LIMIT 1 FOR UPDATE;
    t := clock_timestamp();
    IF FOUND THEN
      IF e.event_type='room_finished' THEN
        IF s.lifecycle_version=2 THEN
          PERFORM public.transition_call_v2(s.id,'provider_end');
        ELSE
          UPDATE public.call_sessions SET status='ended',ended_at=t WHERE id=s.id;
          UPDATE public.call_participants SET left_at=t WHERE session_id=s.id AND left_at IS NULL;
          INSERT INTO public.call_events(session_id,event_type,payload)
            VALUES(s.id,'session_ended_by_provider',jsonb_build_object('event',e.event_type));
        END IF;
      ELSE
        identity_text := e.payload->'participant'->>'identity';
        IF identity_text ~ '^(user|sub):[0-9]{1,19}$' THEN
          IF split_part(identity_text,':',2)::numeric BETWEEN 1 AND 9223372036854775807 THEN
            identity_id := split_part(identity_text,':',2)::bigint;
            UPDATE public.call_participants SET left_at=t
              WHERE session_id=s.id AND left_at IS NULL AND
                ((split_part(identity_text,':',1)='user' AND user_id=identity_id)
                OR (split_part(identity_text,':',1)='sub' AND subaccount_id=identity_id));
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;
  -- Same transaction as session/participant/event writes. Failure rolls all
  -- of those back, leaving the separately committed receipt pending.
  UPDATE public.call_webhook_events SET processed=true,next_attempt_at=NULL WHERE id=e.id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.drain_call_webhooks_v2()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE e record; n integer := 0;
BEGIN
  FOR e IN SELECT id,event_id FROM public.call_webhook_events
    WHERE provider='livekit' AND processed=false
      AND (next_attempt_at IS NULL OR next_attempt_at<=clock_timestamp())
    ORDER BY next_attempt_at NULLS FIRST,id LIMIT 100 FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      IF public.process_call_webhook_v2(e.event_id) THEN n := n+1; END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Failed processing subtransaction is rolled back. One bad event cannot
      -- starve the remaining queue or the expiry/provider-cleanup drainer.
      UPDATE public.call_webhook_events SET next_attempt_at=clock_timestamp()+interval '30 seconds' WHERE id=e.id;
    END;
  END LOOP;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.process_call_webhook_v2(text),public.drain_call_webhooks_v2() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.process_call_webhook_v2(text),public.drain_call_webhooks_v2() TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
