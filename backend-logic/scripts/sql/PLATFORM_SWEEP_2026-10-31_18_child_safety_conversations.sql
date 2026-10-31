-- PLATFORM-SWEEP 18 (CS-3, PS-SAFE-API-908, P1): on a child-safety report or a known-content match in a
-- conversation, the related DM conversation is preserved for a bounded window around the reported content
-- (message ids, text and timestamps), under the same one-year legal hold and access restriction as the other
-- child-safety evidence, and it is part of the restricted export (ids and text only; media stays sealed).
-- Purpose: enticement and trafficking, which the REPORT Act added to the reporting duty, mostly happen in DMs.
--
--   * WHEN (database triggers, atomic with the event that starts them):
--       - a report with reason 'csam' or 'child_grooming' (owner decision 31 Oct: "A child is being groomed or
--         exploited", the same child-safety queue and the same preservation) on a Main DM message (main_dm_message), a Verse DM message
--         (verse_dm_message), an account (user_profile: the direct Main conversation between reporter and
--         reported) or a Verse persona (verse_profile: the direct Verse conversation between them);
--       - a CHILD-SAFETY-L1 match whose upload belonged to a conversation (evidence.conversation_id: a Main
--         thread id, or a Verse DM thread id).
--     A trigger never blocks its event: any failure is caught, recorded in
--     child_safety_conversation_preservation_failures (state code and message only) and retried by
--     retry_child_safety_conversation_preservations_v1 (the essential known-content recovery job runs it).
--   * DURABLE ACROSS A FAILURE (review R2, iMac #1500): when the full preservation fails, the trigger keeps the
--     conversation at once without its media holds (the messages snapshot; media_state 'pending'; failure stage
--     'media'), so a later edit, deletion or purge of the source cannot lose it; the retry then completes the case
--     and the holds. If even the snapshot fails (stage 'snapshot'), the retry tries the full preservation again,
--     then the snapshot; it resolves a failure ONLY with a durable result. A source that is gone by then is marked
--     unrecoverable (never resolved), stays open and counts as stuck, so the job fails and the operator is alerted.
--   * WHO MAY CAUSE IT: the reporter (or the uploader, for a match) must be a participant of that conversation,
--     proven from the database's own rows (a Verse participant through its account's personas). A report on a
--     conversation the reporter isn't in preserves nothing (the report itself stands as before).
--   * THE WINDOW: the reported message (the anchor; for a match or a profile report, the event's time), up to
--     100 messages before it (at or before its time) from the 30 days before, and up to 50 messages after it from the 7 days after
--     that exist when it is preserved. Every message keeps its id, sender, time, edit time, its stored text
--     column and its sealed copy (an AES-GCM envelope bound to its original row: it opens with the
--     application's key, which the database never holds), and its attachment count. No media bytes are copied.
--   * MEDIA: for a reported DM message, the message's case is opened (origin 'user_report') or reused, and the
--     message's own stored objects are held from deletion in child_safety_preserved_media under that case,
--     taken under each object's storage fence (the lock the byte-removal gate takes). An object whose removal
--     had already begun is recorded as not held, never claimed. A match's upload is already sealed as evidence.
--   * RESTRICTED: RLS on, no policy and no privilege for anon, authenticated or service_role on the four new
--     tables. The export is root only, with a live privileged session and a stated purpose, and every use is
--     logged (child_safety_conversation_access_log). Wired to no route: the owner's direct session uses it.
--   * RETENTION: preserve_until >= preserved_at + 1 year. Nothing prunes these rows: as for the other
--     child-safety evidence, retention past one year is a later, deliberate owner decision. No column
--     references rora, so the copy outlives the messages and the accounts (the evidence precedent).
--
--   * THE child_grooming REASON (owner, 31 Oct): content_reports_reason_code_check accepts it (a superset, added NOT VALID
--     then validated; live 31 Oct: 3 reports, all 'spam'), and the one restricted child-safety set
--     (media_safety_restricted_codes_v1, mirrored in the API, the portal and the media worker) includes it, so a
--     subject carrying it is handled only through the child-safety workflow and its owner is never told the reason.
--     The set's function is replaced only from its live definition (md5 feff0b11...) or when it already lists the
--     code; live 31 Oct no index, constraint or view uses it (four functions call it).
-- SENSITIVITY: child-safety evidence and legal-hold storage; two new triggers on existing tables
-- (content_reports, child_safety_known_content_evidence), both exception-guarded so they can never block the
-- insert; it opens child-safety cases for reported DM messages. Pre-approved (owner A3). No existing table,
-- function, row, RLS or grant changes.
-- Rollback: PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.rollback.sql (drops the triggers and functions;
-- keeps every preserved row, renamed aside, because they are under a legal hold).
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE missing text;
BEGIN
  SELECT string_agg(n, ', ') INTO missing FROM unnest(ARRAY['content_reports', 'main_messages', 'main_message_participants',
    'main_message_threads', 'dm_messages', 'dm_members', 'dm_threads', 'verse_sub_accounts', 'rora', 'child_safety_cases',
    'child_safety_preserved_media', 'child_safety_known_content_evidence', 'media_storage_references', 'owned_media_objects',
    'privileged_accounts']) n WHERE to_regclass('public.' || n) IS NULL;
  IF missing IS NOT NULL OR to_regprocedure('public.touch_media_fence_v1(text,text)') IS NULL
     OR to_regprocedure('public.media_safety_restricted_codes_v1()') IS NULL
     OR to_regprocedure('public.child_safety_operator_session_v1(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'child_safety_conversations prerequisite missing: %', coalesce(missing, 'touch_media_fence_v1 / child_safety_operator_session_v1 / media_safety_restricted_codes_v1');
  END IF;
END $$;

-- The child_grooming report reason (owner, 31 Oct) and the restricted child-safety set.
DO $grooming$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.content_reports'::regclass
                  AND conname = 'content_reports_reason_code_check' AND pg_get_constraintdef(oid) LIKE '%''child_grooming''%') THEN
    ALTER TABLE public.content_reports DROP CONSTRAINT IF EXISTS content_reports_reason_code_check;
    ALTER TABLE public.content_reports ADD CONSTRAINT content_reports_reason_code_check CHECK (reason_code IN (
      'illegal_content','csam','child_grooming','credible_threat','doxxing','targeted_harassment','spam','coordinated_abuse',
      'self_harm','misinformation','adult_policy_violation','impersonation','copyright','hate_speech','violent_content','other')) NOT VALID;
    ALTER TABLE public.content_reports VALIDATE CONSTRAINT content_reports_reason_code_check;
  END IF;
  IF NOT ('child_grooming' = ANY (public.media_safety_restricted_codes_v1())) THEN
    IF md5(pg_get_functiondef('public.media_safety_restricted_codes_v1()'::regprocedure)) IS DISTINCT FROM 'feff0b113a33b7d8ca4c7504d6901676' THEN
      RAISE EXCEPTION 'PS-SWEEP 18 refused: media_safety_restricted_codes_v1 drifted from its live definition';
    END IF;
    EXECUTE $def$CREATE OR REPLACE FUNCTION public.media_safety_restricted_codes_v1()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT ARRAY['csam','csam_match','csam_uncertain','csam_suspected_derived','child_safety_review_priority','child_grooming']::text[] $function$$def$;
  END IF;
END
$grooming$;

CREATE TABLE IF NOT EXISTS public.child_safety_preserved_conversations (
  preservation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_kind text NOT NULL CONSTRAINT cs_preserved_conversations_kind CHECK (trigger_kind IN ('child_safety_report', 'known_content_match')),
  content_report_id uuid UNIQUE,
  evidence_id uuid UNIQUE,
  case_reference text REFERENCES public.child_safety_cases(case_reference),
  conversation_kind text NOT NULL CONSTRAINT cs_preserved_conversations_conv CHECK (conversation_kind IN ('main', 'verse_dm')),
  conversation_id text NOT NULL CONSTRAINT cs_preserved_conversations_conv_id CHECK (length(conversation_id) BETWEEN 1 AND 64),
  anchor_message_id text,
  anchor_at timestamptz NOT NULL,
  window_rule jsonb NOT NULL,
  participants jsonb NOT NULL CONSTRAINT cs_preserved_conversations_participants CHECK (jsonb_typeof(participants) = 'array'),
  media jsonb NOT NULL DEFAULT '[]'::jsonb CONSTRAINT cs_preserved_conversations_media CHECK (jsonb_typeof(media) = 'array'),
  message_count integer NOT NULL DEFAULT 0 CONSTRAINT cs_preserved_conversations_count CHECK (message_count >= 0),
  -- Review R2: 'pending' when the messages were preserved but the media holds still have to be completed.
  media_state text NOT NULL DEFAULT 'complete' CONSTRAINT cs_preserved_conversations_media_state CHECK (media_state IN ('complete', 'pending')),
  preserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  preserve_until timestamptz NOT NULL,
  CONSTRAINT cs_preserved_conversations_one_source CHECK (num_nonnulls(content_report_id, evidence_id) = 1),
  CONSTRAINT cs_preserved_conversations_source_kind CHECK ((trigger_kind = 'child_safety_report') = (content_report_id IS NOT NULL)),
  CONSTRAINT cs_preserved_conversations_one_year CHECK (preserve_until >= preserved_at + interval '1 year')
);

CREATE TABLE IF NOT EXISTS public.child_safety_preserved_messages (
  preservation_id uuid NOT NULL REFERENCES public.child_safety_preserved_conversations(preservation_id),
  message_table text NOT NULL CONSTRAINT cs_preserved_messages_table CHECK (message_table IN ('main_messages', 'dm_messages')),
  message_id text NOT NULL,
  sender_user_id bigint,
  sender_subaccount_id bigint,
  sent_at timestamptz NOT NULL,
  edited_at timestamptz,
  visible_at timestamptz,
  body text,
  body_enc text,
  envelope_context text NOT NULL,
  attachment_count integer NOT NULL DEFAULT 0 CONSTRAINT cs_preserved_messages_attachments CHECK (attachment_count >= 0),
  is_anchor boolean NOT NULL DEFAULT false,
  PRIMARY KEY (preservation_id, message_table, message_id)
);

CREATE TABLE IF NOT EXISTS public.child_safety_conversation_preservation_failures (
  id bigserial PRIMARY KEY,
  trigger_kind text NOT NULL CONSTRAINT cs_preservation_failures_kind CHECK (trigger_kind IN ('child_safety_report', 'known_content_match')),
  content_report_id uuid,
  evidence_id uuid,
  error_state text,
  error_message text CONSTRAINT cs_preservation_failures_message CHECK (error_message IS NULL OR length(error_message) <= 300),
  attempts integer NOT NULL DEFAULT 1,
  failed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  resolved_at timestamptz,
  -- Review R2: 'media' = the conversation is preserved (preservation_id) and only its media holds are left;
  -- 'snapshot' = nothing could be preserved yet. A snapshot retry whose source is gone is NOT resolved: it is
  -- marked unrecoverable and stays open (and alerted) for a person.
  stage text NOT NULL DEFAULT 'snapshot' CONSTRAINT cs_preservation_failures_stage CHECK (stage IN ('snapshot', 'media')),
  preservation_id uuid REFERENCES public.child_safety_preserved_conversations(preservation_id),
  unrecoverable_at timestamptz,
  unrecoverable_reason text CONSTRAINT cs_preservation_failures_unrecoverable CHECK (unrecoverable_reason IS NULL OR length(unrecoverable_reason) <= 80),
  CONSTRAINT cs_preservation_failures_media_has_preservation CHECK (stage <> 'media' OR preservation_id IS NOT NULL),
  CONSTRAINT cs_preservation_failures_one_source CHECK (num_nonnulls(content_report_id, evidence_id) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS cs_preservation_failures_one_open
  ON public.child_safety_conversation_preservation_failures ((coalesce(content_report_id, evidence_id))) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS public.child_safety_conversation_access_log (
  id bigserial PRIMARY KEY,
  preservation_id uuid NOT NULL REFERENCES public.child_safety_preserved_conversations(preservation_id),
  actor uuid NOT NULL REFERENCES public.privileged_accounts(id),
  session_ref uuid NOT NULL,
  purpose text NOT NULL CONSTRAINT cs_conversation_access_purpose CHECK (length(btrim(purpose)) BETWEEN 3 AND 300),
  accessed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE public.child_safety_preserved_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_safety_preserved_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_safety_conversation_preservation_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_safety_conversation_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_preserved_conversations, public.child_safety_preserved_messages,
  public.child_safety_conversation_preservation_failures, public.child_safety_conversation_access_log
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.child_safety_conversation_preservation_failures_id_seq, public.child_safety_conversation_access_log_id_seq
  FROM PUBLIC, anon, authenticated, service_role;

-- The preservation itself. Returns the preservation id (a repeat returns the first one unchanged), or NULL when
-- nothing is to be preserved (another reason or subject type, a conversation the reporter isn't in, none found).
-- The media of a preserved conversation's anchor message: held under its case, each object under its storage fence
-- (the lock the byte-removal gate takes). An object whose removal began, or that is deleted, is recorded as not held.
CREATE OR REPLACE FUNCTION public.child_safety_hold_conversation_media_v1(p_kind text, p_anchor text, p_case text,
  p_now timestamptz, p_until timestamptz)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_media jsonb := '[]'::jsonb; v_fence text; v_deleted timestamptz; o record;
BEGIN
  IF p_anchor IS NULL THEN RETURN v_media; END IF;
  FOR o IN
    SELECT DISTINCT ref.bucket, ref.object_key FROM public.media_storage_references ref
     WHERE ref.source_table = CASE p_kind WHEN 'main' THEN 'main_messages' ELSE 'dm_messages' END AND ref.source_id = p_anchor
     ORDER BY ref.bucket, ref.object_key
  LOOP
    v_fence := public.touch_media_fence_v1(o.bucket, o.object_key);
    v_deleted := NULL;
    SELECT m.deleted_at INTO v_deleted FROM public.owned_media_objects m WHERE m.bucket = o.bucket AND m.object_key = o.object_key;
    IF v_fence = 'live' AND v_deleted IS NULL AND p_case IS NOT NULL THEN
      INSERT INTO public.child_safety_preserved_media (case_reference, bucket, object_key, preserved_at, preserve_until)
      VALUES (p_case, o.bucket, o.object_key, p_now, p_until) ON CONFLICT DO NOTHING;
      v_media := v_media || jsonb_build_array(jsonb_build_object('bucket', o.bucket, 'objectKey', o.object_key, 'held', true));
    ELSE
      v_media := v_media || jsonb_build_array(jsonb_build_object('bucket', o.bucket, 'objectKey', o.object_key, 'held', false,
        'fenceState', v_fence, 'deleted', v_deleted IS NOT NULL));
    END IF;
  END LOOP;
  RETURN v_media;
END $function$;
REVOKE ALL ON FUNCTION public.child_safety_hold_conversation_media_v1(text, text, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated, service_role;

-- The open (or a newly opened) child-safety case of a reported DM message.
CREATE OR REPLACE FUNCTION public.child_safety_message_case_v1(p_subject_type text, p_subject_id text, p_report uuid)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_case text;
BEGIN
  SELECT c.case_reference INTO v_case FROM public.child_safety_cases c
   WHERE c.subject_type = p_subject_type AND c.subject_id = p_subject_id AND c.state NOT IN ('resolved', 'closed_no_escalation') LIMIT 1;
  IF v_case IS NULL THEN
    INSERT INTO public.child_safety_cases (case_reference, subject_type, subject_id, state, origin, assessment_ref, opened_by)
    VALUES ('RORA-' || gen_random_uuid()::text, p_subject_type, p_subject_id, 'open', 'user_report', left('cs3:child_safety_report:' || coalesce(p_report::text, 'unknown'), 300), NULL)
    ON CONFLICT DO NOTHING;
    SELECT c.case_reference INTO v_case FROM public.child_safety_cases c
     WHERE c.subject_type = p_subject_type AND c.subject_id = p_subject_id AND c.state NOT IN ('resolved', 'closed_no_escalation') LIMIT 1;
    IF v_case IS NULL THEN RAISE EXCEPTION 'preservation_case_unavailable'; END IF;
  END IF;
  RETURN v_case;
END $function$;
REVOKE ALL ON FUNCTION public.child_safety_message_case_v1(text, text, uuid) FROM PUBLIC, anon, authenticated, service_role;

-- p_media false (review R2): preserve the messages only (no case opened, no media held): the durable snapshot a
-- trigger saves when the full preservation fails; complete_child_safety_preservation_media_v1 finishes it later.
CREATE OR REPLACE FUNCTION public.preserve_child_safety_conversation_v1(p_kind text, p_report uuid, p_evidence uuid, p_media boolean DEFAULT true)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_now timestamptz := clock_timestamp();
  v_until timestamptz := clock_timestamp() + interval '1 year';
  v_rule constant jsonb := jsonb_build_object('before', 100, 'daysBefore', 30, 'after', 50, 'daysAfter', 7);
  r public.content_reports%ROWTYPE;
  v_ev_case text; v_ev_at timestamptz; v_ev_uploader bigint; v_ev_conv text; v_ev_test boolean;
  v_existing uuid;
  v_actor bigint;
  v_kind text;
  v_thread bigint;
  v_dm uuid;
  v_peer bigint;
  v_anchor text;
  v_anchor_at timestamptz;
  v_subject_type text;
  v_subject_id text;
  v_case text;
  v_id uuid := gen_random_uuid();
  v_participants jsonb;
  v_media jsonb := '[]'::jsonb;
  v_media_state text := 'complete';
  v_fence text;
  v_deleted timestamptz;
  v_count integer;
  o record;
BEGIN
  IF p_kind = 'child_safety_report' THEN
    IF p_report IS NULL OR p_evidence IS NOT NULL THEN RAISE EXCEPTION 'preservation_source_invalid'; END IF;
    SELECT x.preservation_id INTO v_existing FROM public.child_safety_preserved_conversations x WHERE x.content_report_id = p_report;
    IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
    SELECT * INTO r FROM public.content_reports x WHERE x.id = p_report;
    IF NOT FOUND OR r.reason_code IS NULL OR r.reason_code NOT IN ('csam', 'child_grooming') OR r.reporter_user_id IS NULL THEN RETURN NULL; END IF;
    v_actor := r.reporter_user_id;
    v_anchor_at := r.created_at;
    IF r.subject_type = 'main_dm_message' THEN
      IF r.subject_id !~ '^[1-9][0-9]{0,17}$' THEN RETURN NULL; END IF;
      SELECT m.thread_id, m.created_at INTO v_thread, v_anchor_at FROM public.main_messages m WHERE m.id = r.subject_id::bigint;
      IF v_thread IS NULL THEN RETURN NULL; END IF;
      v_kind := 'main'; v_anchor := r.subject_id; v_subject_type := r.subject_type; v_subject_id := r.subject_id;
    ELSIF r.subject_type = 'verse_dm_message' THEN
      IF r.subject_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NULL; END IF;
      SELECT d.thread_id, d.created_at INTO v_dm, v_anchor_at FROM public.dm_messages d WHERE d.id = r.subject_id::uuid;
      IF v_dm IS NULL THEN RETURN NULL; END IF;
      v_kind := 'verse_dm'; v_anchor := lower(r.subject_id); v_subject_type := r.subject_type; v_subject_id := r.subject_id;
    ELSIF r.subject_type = 'user_profile' THEN
      IF r.subject_id !~ '^[1-9][0-9]{0,17}$' OR r.subject_id::bigint = v_actor THEN RETURN NULL; END IF;
      v_peer := r.subject_id::bigint;
      SELECT t.id INTO v_thread FROM public.main_message_threads t
       WHERE t.kind = 'dm'
         AND EXISTS (SELECT 1 FROM public.main_message_participants p WHERE p.thread_id = t.id AND p.user_id = v_actor)
         AND EXISTS (SELECT 1 FROM public.main_message_participants p WHERE p.thread_id = t.id AND p.user_id = v_peer)
       ORDER BY t.updated_at DESC, t.id DESC LIMIT 1;
      IF v_thread IS NULL THEN RETURN NULL; END IF;
      v_kind := 'main';
    ELSIF r.subject_type = 'verse_profile' THEN
      IF r.subject_id !~ '^[1-9][0-9]{0,17}$' THEN RETURN NULL; END IF;
      v_peer := r.subject_id::bigint;
      IF EXISTS (SELECT 1 FROM public.verse_sub_accounts sa WHERE sa.id = v_peer AND sa.user_id = v_actor) THEN RETURN NULL; END IF;
      SELECT th.id INTO v_dm FROM public.dm_threads th
       WHERE th.is_group = false
         AND EXISTS (SELECT 1 FROM public.dm_members dm WHERE dm.thread_id = th.id AND dm.subaccount_id = v_peer)
         AND EXISTS (SELECT 1 FROM public.dm_members dm JOIN public.verse_sub_accounts sa ON sa.id = dm.subaccount_id
                      WHERE dm.thread_id = th.id AND sa.user_id = v_actor)
       ORDER BY th.updated_at DESC LIMIT 1;
      IF v_dm IS NULL THEN RETURN NULL; END IF;
      v_kind := 'verse_dm';
    ELSE
      RETURN NULL;
    END IF;
  ELSIF p_kind = 'known_content_match' THEN
    IF p_evidence IS NULL OR p_report IS NOT NULL THEN RAISE EXCEPTION 'preservation_source_invalid'; END IF;
    SELECT x.preservation_id INTO v_existing FROM public.child_safety_preserved_conversations x WHERE x.evidence_id = p_evidence;
    IF v_existing IS NOT NULL THEN RETURN v_existing; END IF;
    SELECT ev.case_reference, ev.detected_at, ev.uploader_user_id, ev.conversation_id, ev.vendor_test
      INTO v_ev_case, v_ev_at, v_ev_uploader, v_ev_conv, v_ev_test
      FROM public.child_safety_known_content_evidence ev WHERE ev.evidence_id = p_evidence;
    IF NOT FOUND OR v_ev_test IS NOT FALSE OR v_ev_conv IS NULL OR v_ev_uploader IS NULL THEN RETURN NULL; END IF;
    v_actor := v_ev_uploader; v_anchor_at := v_ev_at; v_case := v_ev_case;
    IF v_ev_conv ~ '^[1-9][0-9]{0,17}$' THEN
      SELECT t.id INTO v_thread FROM public.main_message_threads t WHERE t.id = v_ev_conv::bigint;
      IF v_thread IS NULL THEN RETURN NULL; END IF;
      v_kind := 'main';
    ELSIF v_ev_conv ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT th.id INTO v_dm FROM public.dm_threads th WHERE th.id = v_ev_conv::uuid;
      IF v_dm IS NULL THEN RETURN NULL; END IF;
      v_kind := 'verse_dm';
    ELSE
      RETURN NULL;
    END IF;
  ELSE
    RAISE EXCEPTION 'preservation_source_invalid';
  END IF;

  -- The reporter (or uploader) must be in the conversation, from the database's own rows.
  IF v_kind = 'main' THEN
    IF NOT EXISTS (SELECT 1 FROM public.main_message_participants p WHERE p.thread_id = v_thread AND p.user_id = v_actor) THEN RETURN NULL; END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('userId', p.user_id, 'username', a.username, 'role', p.role) ORDER BY p.user_id), '[]'::jsonb)
      INTO v_participants FROM public.main_message_participants p LEFT JOIN public.rora a ON a.id = p.user_id WHERE p.thread_id = v_thread;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.dm_members dm JOIN public.verse_sub_accounts sa ON sa.id = dm.subaccount_id
                    WHERE dm.thread_id = v_dm AND sa.user_id = v_actor) THEN RETURN NULL; END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('subaccountId', dm.subaccount_id, 'userId', sa.user_id, 'username', a.username) ORDER BY dm.subaccount_id), '[]'::jsonb)
      INTO v_participants FROM public.dm_members dm LEFT JOIN public.verse_sub_accounts sa ON sa.id = dm.subaccount_id
      LEFT JOIN public.rora a ON a.id = sa.user_id WHERE dm.thread_id = v_dm;
  END IF;

  -- A reported DM message: open (or reuse) its child-safety case, so its own stored objects can be held.
  -- Without p_media (review R2) the messages are preserved now and the case and holds are completed later.
  IF v_subject_type IS NOT NULL THEN
    IF p_media THEN
      v_case := public.child_safety_message_case_v1(v_subject_type, v_subject_id, r.id);
      v_media := public.child_safety_hold_conversation_media_v1(v_kind, v_anchor, v_case, v_now, v_until);
    ELSE
      v_media_state := 'pending';
    END IF;
  END IF;

  INSERT INTO public.child_safety_preserved_conversations (preservation_id, trigger_kind, content_report_id, evidence_id, case_reference,
      conversation_kind, conversation_id, anchor_message_id, anchor_at, window_rule, participants, media, media_state, preserved_at, preserve_until)
  VALUES (v_id, p_kind, p_report, p_evidence, v_case, v_kind, coalesce(v_thread::text, v_dm::text), v_anchor, v_anchor_at, v_rule,
      v_participants, v_media, v_media_state, v_now, v_until);

  IF v_kind = 'main' THEN
    WITH ids AS (
      (SELECT m.id FROM public.main_messages m WHERE m.thread_id = v_thread AND m.created_at <= v_anchor_at
          AND m.created_at >= v_anchor_at - interval '30 days' ORDER BY m.created_at DESC, m.id DESC
          LIMIT CASE WHEN v_anchor IS NULL THEN 100 ELSE 101 END)
      UNION
      (SELECT m.id FROM public.main_messages m WHERE m.thread_id = v_thread AND m.created_at > v_anchor_at
          AND m.created_at <= v_anchor_at + interval '7 days' ORDER BY m.created_at, m.id LIMIT 50)
      UNION
      (SELECT v_anchor::bigint WHERE v_anchor IS NOT NULL)
    )
    INSERT INTO public.child_safety_preserved_messages (preservation_id, message_table, message_id, sender_user_id, sent_at, edited_at,
        visible_at, body, body_enc, envelope_context, attachment_count, is_anchor)
    SELECT v_id, 'main_messages', m.id::text, m.sender_id, m.created_at, m.edited_at, m.visible_at, m.body, m.body_enc,
           'main_messages:' || m.id::text || ':body',
           CASE WHEN jsonb_typeof(m.attachments) = 'array' THEN jsonb_array_length(m.attachments)
                WHEN jsonb_typeof(m.meta -> 'attachments') = 'array' THEN jsonb_array_length(m.meta -> 'attachments') ELSE 0 END,
           coalesce(m.id::text = v_anchor, false)
      FROM public.main_messages m JOIN ids ON ids.id = m.id WHERE m.thread_id = v_thread;
  ELSE
    WITH ids AS (
      (SELECT d.id FROM public.dm_messages d WHERE d.thread_id = v_dm AND d.created_at <= v_anchor_at
          AND d.created_at >= v_anchor_at - interval '30 days' ORDER BY d.created_at DESC, d.id DESC
          LIMIT CASE WHEN v_anchor IS NULL THEN 100 ELSE 101 END)
      UNION
      (SELECT d.id FROM public.dm_messages d WHERE d.thread_id = v_dm AND d.created_at > v_anchor_at
          AND d.created_at <= v_anchor_at + interval '7 days' ORDER BY d.created_at, d.id LIMIT 50)
      UNION
      (SELECT v_anchor::uuid WHERE v_anchor IS NOT NULL)
    )
    INSERT INTO public.child_safety_preserved_messages (preservation_id, message_table, message_id, sender_user_id, sender_subaccount_id,
        sent_at, edited_at, visible_at, body, body_enc, envelope_context, attachment_count, is_anchor)
    SELECT v_id, 'dm_messages', d.id::text, sa.user_id, d.sender_subaccount_id, d.created_at, d.edited_at, d.visible_at, d.content,
           d.content_enc, 'dm_messages:' || d.id::text || ':content',
           (CASE WHEN jsonb_typeof(d.attachments) = 'array' THEN jsonb_array_length(d.attachments) ELSE 0 END)
             + (CASE WHEN d.media_url IS NOT NULL OR d.media_storage_object_key IS NOT NULL THEN 1 ELSE 0 END),
           coalesce(d.id::text = v_anchor, false)
      FROM public.dm_messages d JOIN ids ON ids.id = d.id LEFT JOIN public.verse_sub_accounts sa ON sa.id = d.sender_subaccount_id
     WHERE d.thread_id = v_dm;
  END IF;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  UPDATE public.child_safety_preserved_conversations SET message_count = v_count WHERE preservation_id = v_id;
  RETURN v_id;
END $function$;
REVOKE ALL ON FUNCTION public.preserve_child_safety_conversation_v1(text, uuid, uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;

-- Review R2: finish the case and the media holds of a conversation preserved without them.
CREATE OR REPLACE FUNCTION public.complete_child_safety_preservation_media_v1(p_preservation uuid)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
DECLARE c public.child_safety_preserved_conversations%ROWTYPE; v_case text; v_media jsonb;
BEGIN
  SELECT * INTO c FROM public.child_safety_preserved_conversations x WHERE x.preservation_id = p_preservation FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'preservation_not_found'; END IF;
  IF c.media_state = 'complete' THEN RETURN true; END IF;
  v_case := c.case_reference;
  IF c.trigger_kind = 'child_safety_report' AND c.anchor_message_id IS NOT NULL THEN
    v_case := coalesce(v_case, public.child_safety_message_case_v1(
      CASE c.conversation_kind WHEN 'main' THEN 'main_dm_message' ELSE 'verse_dm_message' END, c.anchor_message_id, c.content_report_id));
  END IF;
  -- A hold made now runs a full year from now (never shorter than the conversation's own term).
  v_media := public.child_safety_hold_conversation_media_v1(c.conversation_kind, c.anchor_message_id, v_case, clock_timestamp(),
    greatest(c.preserve_until, clock_timestamp() + interval '1 year'));
  UPDATE public.child_safety_preserved_conversations x SET case_reference = v_case, media = v_media, media_state = 'complete'
   WHERE x.preservation_id = p_preservation;
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.complete_child_safety_preservation_media_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- The triggers: never block the report or the match record. A failure is kept (state code and message) for the retry.
CREATE OR REPLACE FUNCTION public.child_safety_preserve_reported_conversation_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_state text; v_message text; v_saved uuid; v_stage text;
BEGIN
  BEGIN
    PERFORM public.preserve_child_safety_conversation_v1('child_safety_report', NEW.id, NULL, true);
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE; v_message := left(SQLERRM, 300);
    -- Review R2: keep the conversation now, whatever failed; only the case and media holds wait for the retry.
    BEGIN
      v_saved := public.preserve_child_safety_conversation_v1('child_safety_report', NEW.id, NULL, false);
      v_stage := CASE WHEN v_saved IS NULL THEN NULL ELSE 'media' END; -- NULL: not eligible (nothing to preserve)
    EXCEPTION WHEN OTHERS THEN
      v_saved := NULL; v_stage := 'snapshot';
    END;
    IF v_stage IS NOT NULL THEN
      BEGIN
        INSERT INTO public.child_safety_conversation_preservation_failures (trigger_kind, content_report_id, stage, preservation_id, error_state, error_message)
        VALUES ('child_safety_report', NEW.id, v_stage, v_saved, v_state, v_message) ON CONFLICT DO NOTHING;
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END IF;
  END;
  RETURN NULL;
END $function$;
CREATE OR REPLACE FUNCTION public.child_safety_preserve_match_conversation_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_state text; v_message text; v_saved uuid; v_stage text;
BEGIN
  BEGIN
    PERFORM public.preserve_child_safety_conversation_v1('known_content_match', NULL, NEW.evidence_id, true);
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE; v_message := left(SQLERRM, 300);
    -- Review R2: keep the conversation now, whatever failed; only the case and media holds wait for the retry.
    BEGIN
      v_saved := public.preserve_child_safety_conversation_v1('known_content_match', NULL, NEW.evidence_id, false);
      v_stage := CASE WHEN v_saved IS NULL THEN NULL ELSE 'media' END; -- NULL: not eligible (nothing to preserve)
    EXCEPTION WHEN OTHERS THEN
      v_saved := NULL; v_stage := 'snapshot';
    END;
    IF v_stage IS NOT NULL THEN
      BEGIN
        INSERT INTO public.child_safety_conversation_preservation_failures (trigger_kind, evidence_id, stage, preservation_id, error_state, error_message)
        VALUES ('known_content_match', NEW.evidence_id, v_stage, v_saved, v_state, v_message) ON CONFLICT DO NOTHING;
      EXCEPTION WHEN OTHERS THEN NULL;
      END;
    END IF;
  END;
  RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION public.child_safety_preserve_reported_conversation_v1(), public.child_safety_preserve_match_conversation_v1()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS content_reports_preserve_child_safety_conversation ON public.content_reports;
CREATE TRIGGER content_reports_preserve_child_safety_conversation
  AFTER INSERT ON public.content_reports
  FOR EACH ROW WHEN (NEW.reason_code IN ('csam', 'child_grooming') AND NEW.subject_type IN ('main_dm_message', 'verse_dm_message', 'user_profile', 'verse_profile'))
  EXECUTE FUNCTION public.child_safety_preserve_reported_conversation_v1();
DROP TRIGGER IF EXISTS known_content_evidence_preserve_conversation ON public.child_safety_known_content_evidence;
CREATE TRIGGER known_content_evidence_preserve_conversation
  AFTER INSERT ON public.child_safety_known_content_evidence
  FOR EACH ROW WHEN (NEW.vendor_test IS FALSE AND NEW.conversation_id IS NOT NULL)
  EXECUTE FUNCTION public.child_safety_preserve_match_conversation_v1();

-- The retry (service_role; the essential known-content recovery job calls it). Counts only, no rows.
CREATE OR REPLACE FUNCTION public.retry_child_safety_conversation_preservations_v1(p_limit integer DEFAULT 20)
 RETURNS TABLE (retried integer, resolved integer, open_failures integer, stuck integer)
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
DECLARE f record; v_retried integer := 0; v_resolved integer := 0; v_id uuid; v_saved uuid; v_state text; v_message text; v_pending boolean;
BEGIN
  -- Review R2: a failure is resolved only by a DURABLE result (the media holds completed on a preserved
  -- conversation, or a full preservation). A snapshot retry whose source is gone is marked unrecoverable and kept
  -- open: it counts as stuck, so the recovery job fails and the operator is alerted.
  FOR f IN SELECT x.id, x.trigger_kind, x.content_report_id, x.evidence_id, x.stage, x.preservation_id
             FROM public.child_safety_conversation_preservation_failures x
            WHERE x.resolved_at IS NULL AND x.unrecoverable_at IS NULL
            ORDER BY x.last_attempt_at, x.id LIMIT greatest(1, least(coalesce(p_limit, 20), 100)) FOR UPDATE SKIP LOCKED
  LOOP
    v_retried := v_retried + 1;
    BEGIN
      IF f.stage = 'media' THEN
        PERFORM public.complete_child_safety_preservation_media_v1(f.preservation_id);
        UPDATE public.child_safety_conversation_preservation_failures SET resolved_at = clock_timestamp(), last_attempt_at = clock_timestamp() WHERE id = f.id;
        v_resolved := v_resolved + 1;
      ELSE
        v_id := public.preserve_child_safety_conversation_v1(f.trigger_kind, f.content_report_id, f.evidence_id, true);
        IF v_id IS NULL THEN
          UPDATE public.child_safety_conversation_preservation_failures
             SET unrecoverable_at = clock_timestamp(), unrecoverable_reason = 'source_unavailable', attempts = attempts + 1,
                 last_attempt_at = clock_timestamp()
           WHERE id = f.id;
        ELSE
          SELECT x.media_state = 'pending' INTO v_pending FROM public.child_safety_preserved_conversations x WHERE x.preservation_id = v_id;
          IF v_pending IS TRUE THEN
            -- An earlier snapshot exists without its media holds: complete those next, never resolve before.
            UPDATE public.child_safety_conversation_preservation_failures SET stage = 'media', preservation_id = v_id,
                   last_attempt_at = clock_timestamp() WHERE id = f.id;
          ELSE
            UPDATE public.child_safety_conversation_preservation_failures SET resolved_at = clock_timestamp(), last_attempt_at = clock_timestamp(),
                   preservation_id = v_id WHERE id = f.id;
            v_resolved := v_resolved + 1;
          END IF;
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_state := SQLSTATE; v_message := left(SQLERRM, 300);
      -- The full attempt failed again: keep at least the messages now (the media holds wait).
      v_saved := NULL;
      IF f.stage = 'snapshot' THEN
        BEGIN
          v_saved := public.preserve_child_safety_conversation_v1(f.trigger_kind, f.content_report_id, f.evidence_id, false);
        EXCEPTION WHEN OTHERS THEN v_saved := NULL;
        END;
      END IF;
      UPDATE public.child_safety_conversation_preservation_failures
         SET attempts = attempts + 1, last_attempt_at = clock_timestamp(), error_state = v_state, error_message = v_message,
             stage = CASE WHEN v_saved IS NOT NULL THEN 'media' ELSE stage END,
             preservation_id = coalesce(v_saved, preservation_id)
       WHERE id = f.id;
    END;
  END LOOP;
  RETURN QUERY SELECT v_retried, v_resolved,
    (SELECT count(*)::integer FROM public.child_safety_conversation_preservation_failures x WHERE x.resolved_at IS NULL),
    (SELECT count(*)::integer FROM public.child_safety_conversation_preservation_failures x
      WHERE x.resolved_at IS NULL AND (x.attempts >= 3 OR x.unrecoverable_at IS NOT NULL));
END $function$;
REVOKE ALL ON FUNCTION public.retry_child_safety_conversation_preservations_v1(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.retry_child_safety_conversation_preservations_v1(integer) TO service_role;

-- The restricted export: root only, a live privileged session and a purpose; every use logged. Ids and text only
-- (the stored text column and the sealed copy with its binding context); media stays sealed (no locations).
CREATE OR REPLACE FUNCTION public.export_child_safety_conversation_v1(p_preservation uuid, p_actor uuid, p_session_ref uuid, p_purpose text)
 RETURNS TABLE (preservation_id uuid, case_reference text, trigger_kind text, content_report_id uuid, evidence_id uuid,
                conversation_kind text, conversation_id text, anchor_message_id text, anchor_at timestamptz, window_rule jsonb,
                participants jsonb, preserved_at timestamptz, preserve_until timestamptz,
                message_table text, message_id text, sender_user_id bigint, sender_subaccount_id bigint, sent_at timestamptz,
                edited_at timestamptz, body text, body_enc text, envelope_context text, attachment_count integer, is_anchor boolean)
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.privileged_accounts WHERE id = p_actor AND status = 'active' AND tier = 'root') THEN
    RAISE EXCEPTION 'evidence_owner_required';
  END IF;
  PERFORM public.child_safety_operator_session_v1(p_actor, p_session_ref);
  IF p_purpose IS NULL OR length(btrim(p_purpose)) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'evidence_purpose_required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.child_safety_preserved_conversations c WHERE c.preservation_id = p_preservation) THEN
    RAISE EXCEPTION 'preservation_not_found';
  END IF;
  INSERT INTO public.child_safety_conversation_access_log (preservation_id, actor, session_ref, purpose)
  VALUES (p_preservation, p_actor, p_session_ref, btrim(p_purpose));
  RETURN QUERY
    SELECT c.preservation_id, c.case_reference, c.trigger_kind, c.content_report_id, c.evidence_id, c.conversation_kind, c.conversation_id,
           c.anchor_message_id, c.anchor_at, c.window_rule, c.participants, c.preserved_at, c.preserve_until,
           m.message_table, m.message_id, m.sender_user_id, m.sender_subaccount_id, m.sent_at, m.edited_at, m.body, m.body_enc,
           m.envelope_context, m.attachment_count, m.is_anchor
      FROM public.child_safety_preserved_conversations c
      JOIN public.child_safety_preserved_messages m ON m.preservation_id = c.preservation_id
     WHERE c.preservation_id = p_preservation
     ORDER BY m.sent_at, m.message_id;
END $function$;
REVOKE ALL ON FUNCTION public.export_child_safety_conversation_v1(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON TABLE public.child_safety_preserved_conversations IS
  'PLATFORM-SWEEP 18 (CS-3): a DM conversation window preserved on a child-safety report or a known-content match. Restricted (RLS on, no grants); written only by preserve_child_safety_conversation_v1; read only through export_child_safety_conversation_v1 (root, logged). Never pruned automatically.';
COMMENT ON TABLE public.child_safety_preserved_messages IS
  'PLATFORM-SWEEP 18 (CS-3): the messages of a preserved conversation window: ids, senders, times, stored text and sealed copy (bound to the original row). No media bytes.';
COMMIT;
