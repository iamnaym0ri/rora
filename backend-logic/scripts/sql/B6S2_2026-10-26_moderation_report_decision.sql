-- VERSE-B6S2 migration #4 (iMac SR-EE2-02, #851; coordinator note on #851):
-- a Verse report decision and its action history commit or fail TOGETHER.
--
-- Why. `PATCH /verses/:id/moderation/reports/:reportId` wrote the report row,
-- then the history row (`verse_moderation_actions`) in a second request, and
-- undid the report write if the history insert failed. Between the two writes
-- the decision was visible but still reversible, so:
--   (a) a failed note edit's compensation could erase a later person's
--       successful note (the compensation matched status, not the note);
--   (b) a resend of the same decision was acknowledged as `replayed` from a
--       report row that the first request then rolled back.
-- Both reproduced on disposable PostgreSQL by the iMac (two connections), and
-- on the base before them (inherited).
--
-- Why a function. The API has no direct SQL (shared/db.js refuses it), and the
-- history table is append-only for the API's role (SELECT, INSERT: migration
-- 2026-07-18_channel_hub_security_authority_closure.sql), so no write order
-- can clean up after itself. One function call is one transaction.
--
--   decide_verse_moderation_report_v1(p_report_id bigint, p_verse_id bigint,
--     p_expected_status text, p_updates jsonb, p_action jsonb) -> jsonb
--     Compare-and-set on the status the decision was made against, then the
--     history row, in one transaction:
--       {outcome:"committed", report:<row>, actionId}   both written
--       {outcome:"conflict"}                            nothing written (the
--                                                       status moved, or the
--                                                       report isn't this Verse's)
--       an error                                        nothing written
--     p_updates: only status, resolved_at, resolved_by, resolution_note.
--     p_action: actor_user_id, actor_type, actor_ref, action, from_status,
--     to_status, note, metadata (the row the API wrote before).
--     A concurrent decision on the same report waits for this one's row lock
--     and re-checks the status (READ COMMITTED), so it can't overwrite it.
--
-- Security. SECURITY INVOKER: it runs with the caller's own grants, which for
-- the API's role are already UPDATE on reports and INSERT on actions. No table,
-- column, constraint, RLS policy or existing grant changes. EXECUTE is
-- service_role only.
--
-- Sensitivity. Additive (one new function), no row rewrite, no backfill. It
-- writes moderation history exactly as the API did, atomically. Pre-approved
-- (owner, 22 Oct / 25 Oct); applied only at release under the owner's grant.
-- Order: BEFORE the API. Until it exists, the API refuses report decisions
-- with its existing 503 "moderation backend not available" (nothing written);
-- every other moderation read and write works.
--
-- Rollback: B6S2_2026-10-26_moderation_report_decision.rollback.sql (drops the
-- function; the API then refuses decisions until it is rolled back too).
-- Proof: tests/verseB6S2ReportDecisionPgProof.mjs (disposable postgres:17).
-- Apply with: psql -v ON_ERROR_STOP=1 -f B6S2_2026-10-26_moderation_report_decision.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regclass('public.verse_moderation_reports') IS NULL OR to_regclass('public.verse_moderation_actions') IS NULL THEN
    RAISE EXCEPTION 'verse moderation tables are missing';
  END IF;
  -- The history columns this function writes (actor_type/actor_ref: 2026-08-20 hardening).
  IF (SELECT count(*) FROM pg_attribute
       WHERE attrelid = 'public.verse_moderation_actions'::regclass AND NOT attisdropped
         AND attname IN ('report_id','verse_id','actor_user_id','actor_type','actor_ref','action','from_status','to_status','note','metadata')) <> 10 THEN
    RAISE EXCEPTION 'verse_moderation_actions lacks a column this function writes';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.decide_verse_moderation_report_v1(
  p_report_id bigint, p_verse_id bigint, p_expected_status text, p_updates jsonb, p_action jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE r public.verse_moderation_reports; v_action_id bigint;
BEGIN
  IF p_report_id IS NULL OR p_verse_id IS NULL OR p_expected_status IS NULL
     OR jsonb_typeof(p_updates) IS DISTINCT FROM 'object' OR p_updates = '{}'::jsonb
     OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_updates) k WHERE k NOT IN ('status','resolved_at','resolved_by','resolution_note')) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'report_decision_invalid', DETAIL = 'report, expected status or updates';
  END IF;
  IF jsonb_typeof(p_action) IS DISTINCT FROM 'object' OR coalesce(p_action ->> 'action', '') = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'report_decision_invalid', DETAIL = 'action';
  END IF;

  UPDATE public.verse_moderation_reports SET
    status          = CASE WHEN p_updates ? 'status'          THEN p_updates ->> 'status'                     ELSE status END,
    resolved_at     = CASE WHEN p_updates ? 'resolved_at'     THEN (p_updates ->> 'resolved_at')::timestamptz ELSE resolved_at END,
    resolved_by     = CASE WHEN p_updates ? 'resolved_by'     THEN (p_updates ->> 'resolved_by')::bigint      ELSE resolved_by END,
    resolution_note = CASE WHEN p_updates ? 'resolution_note' THEN p_updates ->> 'resolution_note'            ELSE resolution_note END
   WHERE id = p_report_id AND verse_id = p_verse_id AND status = p_expected_status
  RETURNING * INTO r;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'conflict');
  END IF;

  INSERT INTO public.verse_moderation_actions
    (report_id, verse_id, actor_user_id, actor_type, actor_ref, action, from_status, to_status, note, metadata)
  VALUES
    (r.id, r.verse_id, (p_action ->> 'actor_user_id')::bigint, coalesce(p_action ->> 'actor_type', 'user'), p_action ->> 'actor_ref',
     p_action ->> 'action', p_action ->> 'from_status', p_action ->> 'to_status', p_action ->> 'note',
     coalesce(p_action -> 'metadata', '{}'::jsonb))
  RETURNING id INTO v_action_id;

  RETURN jsonb_build_object('outcome', 'committed', 'report', to_jsonb(r), 'actionId', v_action_id);
END $$;

REVOKE ALL ON FUNCTION public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb) TO service_role;
  END IF;
END $$;

COMMENT ON FUNCTION public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb) IS
  'VERSE-B6S2 #4: a Verse report decision and its history row in one transaction (compare-and-set on the expected status).';

COMMIT;
