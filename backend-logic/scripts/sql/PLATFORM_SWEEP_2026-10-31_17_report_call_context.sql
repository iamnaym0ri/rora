-- PLATFORM-SWEEP 17 (CS-2 / 16-6b, PS-AGE-API-907, P1): a person reported from inside a call. The report itself
-- is the existing POST /rora/main/moderation/report (subject_type user_profile in a Main call, verse_profile for
-- a Verse persona). This adds the call's details to that report, so a moderator sees which call it came from.
--
--   * record_report_call_context_v1(report, session) attaches the details ONLY when the database proves, from
--     its own rows, that the reporter's account and the reported person were both participants of that call
--     session: call_participants rows for the reporter's account (Main) or any of its personas (Verse), and for
--     the reported account (user_profile) or persona (verse_profile); the session's scope must match the subject
--     type. The client sends only the session id; it can never attach a call it wasn't in, or name someone who
--     wasn't in it. Anything unproven attaches nothing and says why (a fixed vocabulary, never a row).
--   * What is stored is a snapshot, so it survives the call rows: the session id, scope, Verse key, thread id,
--     mode, the session's start and end, when the reporter and the reported person joined and left, and the
--     participant count. No media, no audio, no transcript (none exists: calls are not recorded).
--   * One context per report (primary key). The table lives as long as its report (FK ON DELETE CASCADE).
--
-- Grants: RLS on; no grants for anon or authenticated; service_role SELECT only (the moderator report listing,
-- moderationArch/moderation/reportContext.js); the function is EXECUTE for service_role only.
-- Deletion: no column references rora; the row follows its content_reports row.
-- Lock and backfill: one new table and one new function; no existing table, function, row or grant changes.
-- Rollback: PLATFORM_SWEEP_2026-10-31_17_report_call_context.rollback.sql (drops the function; RENAMES the table
-- aside, so no attached call details are lost).
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-31_17_report_call_context.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regclass('public.content_reports') IS NULL OR to_regclass('public.call_sessions') IS NULL
     OR to_regclass('public.call_participants') IS NULL OR to_regclass('public.verse_sub_accounts') IS NULL THEN
    RAISE EXCEPTION 'report_call_context prerequisite missing: content_reports, call_sessions, call_participants, verse_sub_accounts';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.content_report_call_contexts (
  report_id uuid PRIMARY KEY REFERENCES public.content_reports(id) ON DELETE CASCADE,
  call_session_id bigint NOT NULL,
  scope text NOT NULL CONSTRAINT content_report_call_contexts_scope CHECK (scope IN ('main', 'verse')),
  verse_key text CONSTRAINT content_report_call_contexts_verse_key CHECK (verse_key IS NULL OR length(verse_key) BETWEEN 1 AND 120),
  thread_id text CONSTRAINT content_report_call_contexts_thread CHECK (thread_id IS NULL OR length(thread_id) BETWEEN 1 AND 120),
  mode text CONSTRAINT content_report_call_contexts_mode CHECK (mode IS NULL OR length(mode) BETWEEN 1 AND 20),
  session_started_at timestamptz NOT NULL,
  session_ended_at timestamptz,
  reporter_joined_at timestamptz NOT NULL,
  reporter_left_at timestamptz,
  subject_joined_at timestamptz NOT NULL,
  subject_left_at timestamptz,
  participant_count integer NOT NULL CONSTRAINT content_report_call_contexts_count CHECK (participant_count BETWEEN 2 AND 10000),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.content_report_call_contexts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_report_call_contexts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.content_report_call_contexts TO service_role;

-- 'attached' | 'already_attached' | 'report_unknown' | 'unsupported_subject' | 'session_unknown' | 'not_in_call'
CREATE OR REPLACE FUNCTION public.record_report_call_context_v1(p_report uuid, p_session bigint)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  r public.content_reports%ROWTYPE;
  s public.call_sessions%ROWTYPE;
  v_subject bigint;
  v_rep_joined timestamptz; v_rep_left timestamptz; v_rep_open boolean;
  v_sub_joined timestamptz; v_sub_left timestamptz; v_sub_open boolean;
  v_count integer;
  v_inserted integer;
BEGIN
  IF p_report IS NULL OR p_session IS NULL THEN RETURN 'report_unknown'; END IF;
  SELECT * INTO r FROM public.content_reports WHERE id = p_report;
  IF NOT FOUND OR r.reporter_user_id IS NULL THEN RETURN 'report_unknown'; END IF;
  IF r.subject_type NOT IN ('user_profile', 'verse_profile') OR r.subject_id !~ '^[1-9][0-9]{0,17}$' THEN RETURN 'unsupported_subject'; END IF;
  v_subject := r.subject_id::bigint;
  SELECT * INTO s FROM public.call_sessions WHERE id = p_session;
  IF NOT FOUND THEN RETURN 'session_unknown'; END IF;
  -- A Main call's people are accounts; a Verse call's are personas.
  IF (r.subject_type = 'user_profile') IS DISTINCT FROM (s.scope = 'main')
     OR (r.subject_type = 'verse_profile') IS DISTINCT FROM (s.scope = 'verse') THEN
    RETURN 'not_in_call';
  END IF;

  IF s.scope = 'main' THEN
    IF v_subject = r.reporter_user_id THEN RETURN 'not_in_call'; END IF;
    SELECT min(p.joined_at), max(p.left_at), coalesce(bool_or(p.left_at IS NULL), false)
      INTO v_rep_joined, v_rep_left, v_rep_open
      FROM public.call_participants p WHERE p.session_id = s.id AND p.user_id = r.reporter_user_id;
    SELECT min(p.joined_at), max(p.left_at), coalesce(bool_or(p.left_at IS NULL), false)
      INTO v_sub_joined, v_sub_left, v_sub_open
      FROM public.call_participants p WHERE p.session_id = s.id AND p.user_id = v_subject;
  ELSE
    -- The reporter is proven by ITS ACCOUNT's personas (never by a persona id the client sent), the subject is the
    -- reported persona, and they must belong to different accounts.
    IF EXISTS (SELECT 1 FROM public.verse_sub_accounts sa WHERE sa.id = v_subject AND sa.user_id = r.reporter_user_id) THEN
      RETURN 'not_in_call';
    END IF;
    SELECT min(p.joined_at), max(p.left_at), coalesce(bool_or(p.left_at IS NULL), false)
      INTO v_rep_joined, v_rep_left, v_rep_open
      FROM public.call_participants p
      WHERE p.session_id = s.id AND p.subaccount_id IN (SELECT sa.id FROM public.verse_sub_accounts sa WHERE sa.user_id = r.reporter_user_id);
    SELECT min(p.joined_at), max(p.left_at), coalesce(bool_or(p.left_at IS NULL), false)
      INTO v_sub_joined, v_sub_left, v_sub_open
      FROM public.call_participants p WHERE p.session_id = s.id AND p.subaccount_id = v_subject;
  END IF;
  IF v_rep_joined IS NULL OR v_sub_joined IS NULL THEN RETURN 'not_in_call'; END IF;

  SELECT count(DISTINCT coalesce('u' || p.user_id::text, 's' || p.subaccount_id::text))::integer INTO v_count
    FROM public.call_participants p WHERE p.session_id = s.id;

  INSERT INTO public.content_report_call_contexts (report_id, call_session_id, scope, verse_key, thread_id, mode,
      session_started_at, session_ended_at, reporter_joined_at, reporter_left_at, subject_joined_at, subject_left_at, participant_count)
    VALUES (r.id, s.id, s.scope, s.verse_key, s.thread_id, s.mode, s.created_at, s.ended_at,
      v_rep_joined, CASE WHEN v_rep_open THEN NULL ELSE v_rep_left END,
      v_sub_joined, CASE WHEN v_sub_open THEN NULL ELSE v_sub_left END, greatest(v_count, 2))
    ON CONFLICT (report_id) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN CASE WHEN v_inserted = 1 THEN 'attached' ELSE 'already_attached' END;
END $$;
REVOKE ALL ON FUNCTION public.record_report_call_context_v1(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_report_call_context_v1(uuid, bigint) TO service_role;

COMMENT ON TABLE public.content_report_call_contexts IS 'PLATFORM-SWEEP 17 (CS-2): the call a report was filed from (snapshot; follows its report).';
COMMIT;
