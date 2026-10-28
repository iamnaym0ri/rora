-- PLATFORM-SWEEP 01 — CHILD-SAFETY-L1 known-content match evidence, legal hold
-- and the one-transaction match record (brief Part 3 §4; pipeline L1 / D2-L5,
-- reporting half of D2-L4). Pre-approved by the owner (28 Oct, A3); SENSITIVE:
-- child-safety / legal-hold / deletion semantics, a CHECK widening on an
-- existing table, and a new private storage bucket.
--
-- WHAT EXISTS AND IS REUSED (not duplicated):
--   child_safety_cases            the case; origin 'specialist_match' and state
--                                 'awaiting_external_report' with external_report_status
--                                 'not_reported' = the brief's `report_pending`;
--                                 record_child_safety_report_v1 (root/admin) records the
--                                 NCMEC reference and moves it to `reported`.
--   child_safety_preserved_media  (bucket, object_key, preserve_until): the single
--                                 byte-removal gate begin_media_storage_removal_v1 already
--                                 refuses to remove an object listed here.
--   moderation_subject_state      the account suspension (user_profile row), read by
--                                 requireAuth on every request.
--   moderation_events             the moderation audit log (append-only after 02).
--
-- WHAT THIS ADDS:
--   0. child_safety_cases.subject_type accepts 'upload_admission' (additive CHECK
--      widening; existing rows re-validated, none rewritten). The subject of a
--      blocked upload is its evidence id: no post or message ever existed.
--   1. child_safety_known_content_evidence: one row per match. Provider answer
--      (classification, match type, hashes; never a URL), surface and ids, the
--      content sha256/MIME/size, the coarse address (/24, /48), the account
--      snapshot (the MAIN-B5 preservation precedent: no password, no birth date),
--      whether the sealed bytes were preserved and where, the seal envelope
--      (wrapped data key, IVs, tags, sealed facts: exact address and user agent
--      are ONLY inside the seal), preserve_until >= recorded_at + 1 year.
--      NO FOREIGN KEY to public.rora, deliberately: the account purge walks FKs
--      to rora, and the evidence must outlive the account (child_safety_cases
--      made the same choice). RLS on, no policy, nothing granted to anon,
--      authenticated or service_role: only the functions below touch it.
--   2. child_safety_evidence_access_log: append-only record of every owner
--      export (RLS on, nothing granted; only the export function inserts).
--   3. record_known_content_match_v1(evidence_id, uploader, match, evidence):
--      ONE transaction: case (unless the vendor TEST class), evidence row,
--      preserved-object row, suspension, and the moderation_events rows.
--      Idempotent on evidence_id. service_role EXECUTE.
--      The suspension is a removed user_profile state with reason codes
--      csam_match (the existing restricted specialist-match code, first, so
--      every database and worker list treats it as restricted) and
--      child_safety_match (the brief's name, restricted in contracts.js), and
--      no suspended_until (an existing one is removed), so it never lapses on
--      its own. The live ban layer (TRACK_B_2026-10-03_ban_hides_content.sql,
--      account_is_banned_v1 / account_content_hidden_v1) then hides the
--      account's EXISTING posts, comments, messages, profile, personas and
--      resources, and the byte authority refuses its media, pending review.
--      Lifting it is a lowering decision on a restricted code: only a safety
--      operator (moderationDecisionGuard.assertMayDecideSubject).
--   4. account_child_safety_hold_v1(user) -> the latest preserve_until in force,
--      or NULL: the account-cleanup prerequisite refuses a purge while a hold
--      is in force (accountCleanupService.runCleanupPrerequisites).
--   5. export_known_content_evidence_v1(evidence, actor, session_ref, purpose):
--      ROOT only, with a live privileged session; logs the access, returns the
--      envelope and object location (ciphertext only; the API holds no
--      private key). Wired to no route: the owner's direct session uses it
--      (runbook in the CHILD-SAFETY-L1 report).
--   6. storage bucket `child-safety-evidence`: private, 64 MiB limit,
--      application/octet-stream only (sealed ciphertext).
--
-- No existing row is rewritten. No existing grant or RLS changes.
-- Rollback: PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.rollback.sql
-- (refuses while any evidence or access-log row exists: evidence under a legal
-- hold is never dropped by a rollback).

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 0 ──────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.child_safety_cases'::regclass
                  AND conname = 'child_safety_cases_subject_type_check' AND pg_get_constraintdef(oid) LIKE '%upload_admission%') THEN
    ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_subject_type_check;
    ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_subject_type_check
      CHECK (subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text,
        'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text,
        'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text,
        'upload_admission'::text]));
  END IF;
END $$;

-- 1 ──────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.child_safety_known_content_evidence (
  evidence_id          uuid        PRIMARY KEY,
  case_reference       text        REFERENCES public.child_safety_cases(case_reference),
  vendor_test          boolean     NOT NULL DEFAULT false,
  uploader_user_id     bigint,
  detected_at          timestamptz NOT NULL,
  recorded_at          timestamptz NOT NULL DEFAULT clock_timestamp(),
  provider             text        NOT NULL CHECK (provider ~ '^[a-z0-9_.-]{2,40}$'),
  providers            text[]      NOT NULL,
  classification       text        CHECK (classification IS NULL OR length(classification) <= 80),
  match_type           text        CHECK (match_type IS NULL OR length(match_type) <= 40),
  provider_match       jsonb       NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(provider_match) = 'object'),
  surface              text        NOT NULL CHECK (length(surface) BETWEEN 1 AND 120),
  verse_id             text,
  conversation_id      text,
  intent               text,
  content_sha256       text        NOT NULL CHECK (content_sha256 ~ '^[0-9a-f]{64}$'),
  mime                 text        NOT NULL CHECK (length(mime) BETWEEN 1 AND 120),
  media_class          text        NOT NULL CHECK (length(media_class) BETWEEN 1 AND 40),
  size_bytes           bigint      NOT NULL CHECK (size_bytes > 0),
  coarse_address       text,
  account_snapshot     jsonb       CHECK (account_snapshot IS NULL OR jsonb_typeof(account_snapshot) = 'object'),
  bytes_preserved      boolean     NOT NULL,
  evidence_bucket      text,
  evidence_object_key  text,
  seal                 jsonb       CHECK (seal IS NULL OR jsonb_typeof(seal) = 'object'),
  preserve_until       timestamptz NOT NULL,
  CONSTRAINT child_safety_known_content_evidence_one_year CHECK (preserve_until >= recorded_at + interval '1 year'),
  CONSTRAINT child_safety_known_content_evidence_case_unless_test CHECK (vendor_test OR case_reference IS NOT NULL),
  CONSTRAINT child_safety_known_content_evidence_preserved_has_object CHECK (
    NOT bytes_preserved OR (evidence_bucket IS NOT NULL AND evidence_object_key IS NOT NULL AND seal IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS child_safety_known_content_evidence_uploader_idx
  ON public.child_safety_known_content_evidence (uploader_user_id, preserve_until) WHERE NOT vendor_test;
CREATE INDEX IF NOT EXISTS child_safety_known_content_evidence_case_idx
  ON public.child_safety_known_content_evidence (case_reference);
COMMENT ON TABLE public.child_safety_known_content_evidence IS
  'CHILD-SAFETY-L1: one row per known-content match at upload admission. Restricted (RLS on, no grants); written only by record_known_content_match_v1; read only through export_known_content_evidence_v1 (root, logged). Bytes are sealed to the owner''s public key in the child-safety-evidence bucket. Never pruned automatically: retention past preserve_until is a deliberate owner decision.';

CREATE TABLE IF NOT EXISTS public.child_safety_evidence_access_log (
  id           bigserial   PRIMARY KEY,
  evidence_id  uuid        NOT NULL REFERENCES public.child_safety_known_content_evidence(evidence_id),
  actor        uuid        NOT NULL REFERENCES public.privileged_accounts(id),
  session_ref  uuid        NOT NULL,
  purpose      text        NOT NULL CHECK (length(btrim(purpose)) BETWEEN 3 AND 300),
  accessed_at  timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMENT ON TABLE public.child_safety_evidence_access_log IS
  'CHILD-SAFETY-L1: append-only log of every evidence export. Written only by export_known_content_evidence_v1.';

ALTER TABLE public.child_safety_known_content_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_safety_evidence_access_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_known_content_evidence, public.child_safety_evidence_access_log
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.child_safety_evidence_access_log_id_seq FROM PUBLIC, anon, authenticated, service_role;

-- 3 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.record_known_content_match_v1(
  p_evidence_id uuid, p_uploader bigint, p_match jsonb, p_evidence jsonb
) RETURNS TABLE (case_reference text, preserve_until timestamptz, suspended boolean)
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_now      timestamptz := clock_timestamp();
  v_until    timestamptz := clock_timestamp() + interval '1 year';
  v_test     boolean;
  v_case     text := NULL;
  v_provider text;
  v_preserved boolean;
  v_account  jsonb := NULL;
  v_existing public.child_safety_known_content_evidence;
BEGIN
  IF p_evidence_id IS NULL THEN RAISE EXCEPTION 'evidence_id_required'; END IF;
  IF p_match IS NULL OR jsonb_typeof(p_match) <> 'object' OR p_evidence IS NULL OR jsonb_typeof(p_evidence) <> 'object' THEN
    RAISE EXCEPTION 'match_payload_invalid';
  END IF;

  -- Idempotent on the evidence id: a retried call returns the first record.
  SELECT * INTO v_existing FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id;
  IF FOUND THEN
    RETURN QUERY SELECT v_existing.case_reference, v_existing.preserve_until, (NOT v_existing.vendor_test AND v_existing.uploader_user_id IS NOT NULL);
    RETURN;
  END IF;

  v_test := coalesce((p_match->>'vendorTest')::boolean, false);
  v_provider := p_match->>'provider';
  v_preserved := coalesce((p_evidence->>'bytesPreserved')::boolean, false);
  IF v_provider IS NULL OR v_provider !~ '^[a-z0-9_.-]{2,40}$' THEN RAISE EXCEPTION 'match_provider_invalid'; END IF;
  IF v_test AND v_preserved THEN RAISE EXCEPTION 'vendor_test_is_not_evidence'; END IF;

  IF p_uploader IS NOT NULL AND NOT v_test THEN
    SELECT jsonb_build_object('id', a.id, 'username', a.username, 'name', a.name, 'email', a.email, 'email_enc', a.email_enc,
             'email_verified', a.email_verified, 'created_via', a.created_via, 'created_at', a.created_at,
             'last_login_at', a.last_login_at, 'age_band', a.age_band, 'is_minor', a.is_minor)
      INTO v_account FROM public.rora a WHERE a.id = p_uploader;
  END IF;

  IF NOT v_test THEN
    v_case := 'RORA-' || gen_random_uuid()::text;
    INSERT INTO public.child_safety_cases (case_reference, subject_type, subject_id, state, origin, assessment_ref, opened_by)
    VALUES (v_case, 'upload_admission', p_evidence_id::text, 'awaiting_external_report', 'specialist_match',
            left('known_content:' || v_provider || ':' || p_evidence_id::text, 300), NULL);
  END IF;

  INSERT INTO public.child_safety_known_content_evidence (
    evidence_id, case_reference, vendor_test, uploader_user_id, detected_at, recorded_at, provider, providers,
    classification, match_type, provider_match, surface, verse_id, conversation_id, intent,
    content_sha256, mime, media_class, size_bytes, coarse_address, account_snapshot,
    bytes_preserved, evidence_bucket, evidence_object_key, seal, preserve_until)
  VALUES (
    p_evidence_id, v_case, v_test, p_uploader,
    coalesce((p_evidence->>'occurredAt')::timestamptz, v_now), v_now, v_provider,
    coalesce(ARRAY(SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_match->'providers') = 'array' THEN p_match->'providers' ELSE '[]'::jsonb END)), ARRAY[]::text[]),
    left(p_match->>'classification', 80), left(p_match->>'matchType', 40),
    jsonb_build_object('scannedSha256', p_match->'scannedSha256', 'scannedSha1Base32', p_match->'scannedSha1Base32',
                       'nearMatches', coalesce(p_match->'nearMatches', '[]'::jsonb)),
    coalesce(left(p_evidence->>'surface', 120), 'unknown'), left(p_evidence->>'verseId', 40), left(p_evidence->>'conversationId', 80),
    left(p_evidence->>'intent', 120),
    p_evidence->>'contentSha256', left(p_evidence->>'mime', 120), left(p_evidence->>'mediaClass', 40),
    (p_evidence->>'sizeBytes')::bigint, left(p_evidence->>'coarseAddress', 64), v_account,
    v_preserved,
    CASE WHEN v_preserved THEN p_evidence->>'bucket' END,
    CASE WHEN v_preserved THEN p_evidence->>'objectKey' END,
    CASE WHEN jsonb_typeof(p_evidence->'envelope') = 'object' THEN p_evidence->'envelope' END,
    v_until);

  IF v_preserved THEN
    INSERT INTO public.child_safety_preserved_media (case_reference, bucket, object_key, preserved_at, preserve_until)
    VALUES (v_case, p_evidence->>'bucket', p_evidence->>'objectKey', v_now, v_until)
    ON CONFLICT DO NOTHING;
  END IF;

  IF NOT v_test AND p_uploader IS NOT NULL THEN
    INSERT INTO public.moderation_subject_state AS s (subject_type, subject_id, origin_architecture, owner_user_id,
        visibility_state, decision_state, reason_codes, metadata, updated_at)
    VALUES ('user_profile', p_uploader::text, 'main', p_uploader, 'removed', 'actioned', '["csam_match","child_safety_match"]'::jsonb,
        jsonb_build_object('ban_type', 'suspension', 'suspension_kind', 'child_safety_match', 'case_reference', v_case, 'suspended_at', v_now),
        v_now)
    ON CONFLICT (subject_type, subject_id) DO UPDATE SET
      visibility_state = 'removed',
      decision_state = 'actioned',
      reason_codes = (SELECT coalesce(jsonb_agg(DISTINCT c), '[]'::jsonb) FROM jsonb_array_elements_text(
          (CASE WHEN jsonb_typeof(s.reason_codes) = 'array' THEN s.reason_codes ELSE '[]'::jsonb END) || '["csam_match","child_safety_match"]'::jsonb) AS c),
      metadata = (coalesce(s.metadata, '{}'::jsonb) - 'suspended_until')
                 || jsonb_build_object('ban_type', 'suspension', 'suspension_kind', 'child_safety_match', 'case_reference', v_case, 'suspended_at', v_now),
      updated_at = v_now;

    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, new_state, reason_codes)
    VALUES ('user_profile', p_uploader::text, 'account_restricted', 'system', 'known_content_admission',
            jsonb_build_object('visibility', 'removed', 'decision', 'actioned', 'case_reference', v_case), '["csam_match","child_safety_match"]'::jsonb);
  END IF;

  INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, new_state, reason_codes)
  VALUES ('upload_admission', p_evidence_id::text, 'auto_removed', 'system', 'known_content_admission',
          jsonb_build_object('case_reference', v_case, 'vendor_test', v_test, 'provider', v_provider, 'bytes_preserved', v_preserved),
          CASE WHEN v_test THEN '[]'::jsonb ELSE '["csam_match","child_safety_match"]'::jsonb END);

  RETURN QUERY SELECT v_case, v_until, (NOT v_test AND p_uploader IS NOT NULL);
END $function$;

-- 4 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.account_child_safety_hold_v1(p_user_id bigint)
  RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT max(e.preserve_until) FROM public.child_safety_known_content_evidence e
   WHERE e.uploader_user_id = p_user_id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp();
$function$;

-- 5 ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.export_known_content_evidence_v1(
  p_evidence_id uuid, p_actor uuid, p_session_ref uuid, p_purpose text
) RETURNS TABLE (evidence_id uuid, case_reference text, bytes_preserved boolean, evidence_bucket text,
                 evidence_object_key text, seal jsonb, preserve_until timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE e public.child_safety_known_content_evidence;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.privileged_accounts WHERE id = p_actor AND status = 'active' AND tier = 'root') THEN
    RAISE EXCEPTION 'evidence_owner_required';
  END IF;
  PERFORM public.child_safety_operator_session_v1(p_actor, p_session_ref);
  IF p_purpose IS NULL OR length(btrim(p_purpose)) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'evidence_purpose_required'; END IF;
  SELECT * INTO e FROM public.child_safety_known_content_evidence x WHERE x.evidence_id = p_evidence_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'evidence_not_found'; END IF;
  INSERT INTO public.child_safety_evidence_access_log (evidence_id, actor, session_ref, purpose)
  VALUES (p_evidence_id, p_actor, p_session_ref, btrim(p_purpose));
  RETURN QUERY SELECT e.evidence_id, e.case_reference, e.bytes_preserved, e.evidence_bucket, e.evidence_object_key, e.seal, e.preserve_until;
END $function$;

REVOKE ALL ON FUNCTION public.record_known_content_match_v1(uuid, bigint, jsonb, jsonb),
                       public.account_child_safety_hold_v1(bigint),
                       public.export_known_content_evidence_v1(uuid, uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_known_content_match_v1(uuid, bigint, jsonb, jsonb),
                          public.account_child_safety_hold_v1(bigint)
  TO service_role;
-- export_known_content_evidence_v1: no API grant; the owner's direct session runs it.

-- 6 ──────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('child-safety-evidence', 'child-safety-evidence', false, 67108864, ARRAY['application/octet-stream'])
    ON CONFLICT (id) DO NOTHING;
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'child-safety-evidence' AND public IS DISTINCT FROM false) THEN
      RAISE EXCEPTION 'child_safety_evidence_bucket_not_private';
    END IF;
  END IF;
END $$;

COMMIT;
