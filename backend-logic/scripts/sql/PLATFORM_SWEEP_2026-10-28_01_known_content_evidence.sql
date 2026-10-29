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
--      application/octet-stream only (sealed ciphertext and the sealed-envelope
--      match records the API writes BEFORE the database step).
--   7. (iMac review, 29 Oct) recovery and alerts:
--      child_safety_known_content_alerts, the owner-alert outbox written in the
--      record transaction; known_content_match_status_v1 (status-first recovery
--      and the readiness probe); mark_known_content_bytes_preserved_v1 (bytes
--      that reached the bucket after the record, digest-checked);
--      claim_known_content_alerts_v1 / finish_known_content_alert_v1 (lease,
--      bounded backoff, sent or failed after 8 attempts);
--      known_content_alert_states_v1 (the portal's per-case delivery state).
--      The export (5) returns every reporting fact the runbook needs, never bytes.
--   8. (iMac review, rollback hold condition) child_safety_hold_guard_v1 and the
--      BEFORE DELETE trigger rora_child_safety_hold_guard on public.rora: no
--      code version can delete an account whose evidence is under its hold.
--      The evidence row stores the planned evidence locator even before the
--      bytes are confirmed (bytes_preserved says whether they are).
--   9. (iMac review PS-SAFE-API-714) known_content_seal_envelope_valid_v1 and
--      known_content_seal_digest_v1: ONE strict, never-NULL definition of a
--      well-formed seal envelope (the algorithm, the wrapped key, IVs, tags,
--      sealed facts and a 64-hex ciphertext digest). Every gate uses it: the
--      evidence row's seal CHECK, the record function (an envelope that is
--      present must be valid; preserved bytes need one), the mark function
--      (a NULL or malformed digest is refused, also for rows already marked)
--      and migration 04's fallback CHECKs and delete guard. SQL NULL can no
--      longer pass any of them. The validation proves envelope/digest
--      CONSISTENCY; the encryption itself is the API's sealer (evidenceSeal.js).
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
-- iMac review PS-SAFE-API-714: a seal envelope is valid only when every field
-- the sealer writes is present and well-formed. Never NULL: a missing or
-- malformed envelope is false, so no CHECK or IF can pass it by NULL.
CREATE OR REPLACE FUNCTION public.known_content_seal_envelope_valid_v1(p_envelope jsonb)
  RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE
  SET search_path TO 'pg_catalog'
AS $function$
  SELECT coalesce(
    jsonb_typeof(p_envelope) = 'object'
    AND p_envelope->>'alg' = 'rora-evidence-seal.v1:RSA-OAEP-256+A256GCM'
    AND jsonb_typeof(p_envelope->'contentCiphertextSha256') = 'string'
    AND (p_envelope->>'contentCiphertextSha256') ~ '^[0-9a-f]{64}$'
    AND jsonb_typeof(p_envelope->'wrappedKey') = 'string' AND (p_envelope->>'wrappedKey') ~ '^[A-Za-z0-9+/]+={0,2}$'
    AND jsonb_typeof(p_envelope->'contentIv') = 'string' AND (p_envelope->>'contentIv') ~ '^[A-Za-z0-9+/]+={0,2}$'
    AND jsonb_typeof(p_envelope->'contentTag') = 'string' AND (p_envelope->>'contentTag') ~ '^[A-Za-z0-9+/]+={0,2}$'
    AND jsonb_typeof(p_envelope->'factsIv') = 'string' AND (p_envelope->>'factsIv') ~ '^[A-Za-z0-9+/]+={0,2}$'
    AND jsonb_typeof(p_envelope->'factsTag') = 'string' AND (p_envelope->>'factsTag') ~ '^[A-Za-z0-9+/]+={0,2}$'
    AND jsonb_typeof(p_envelope->'factsCiphertext') = 'string' AND (p_envelope->>'factsCiphertext') ~ '^[A-Za-z0-9+/]+={0,2}$',
    false);
$function$;

-- The envelope's ciphertext digest, or NULL when the envelope is not valid.
-- Callers compare with `= x IS TRUE` (or IS NOT TRUE to refuse), never bare.
CREATE OR REPLACE FUNCTION public.known_content_seal_digest_v1(p_envelope jsonb)
  RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT CASE WHEN public.known_content_seal_envelope_valid_v1(p_envelope) THEN p_envelope->>'contentCiphertextSha256' END;
$function$;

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
  seal                 jsonb       CHECK (seal IS NULL OR public.known_content_seal_envelope_valid_v1(seal)),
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

CREATE TABLE IF NOT EXISTS public.child_safety_known_content_alerts (
  alert_id         bigserial   PRIMARY KEY,
  evidence_id      uuid        NOT NULL UNIQUE REFERENCES public.child_safety_known_content_evidence(evidence_id),
  kind             text        NOT NULL CHECK (kind IN ('match', 'vendor_test')),
  created_at       timestamptz NOT NULL DEFAULT clock_timestamp(),
  attempts         integer     NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  sent_at          timestamptz,
  failed_at        timestamptz,
  last_failure     text        CHECK (last_failure IS NULL OR last_failure ~ '^[a-z0-9_]{1,60}$')
);
COMMENT ON TABLE public.child_safety_known_content_alerts IS
  'CHILD-SAFETY-L1: the owner-alert outbox, one row per recorded match, written in the record transaction; claimed, retried with backoff and finished as sent or failed (visible on the case in the portal).';
ALTER TABLE public.child_safety_known_content_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_known_content_alerts FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.child_safety_known_content_alerts_alert_id_seq FROM PUBLIC, anon, authenticated, service_role;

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
  -- iMac review PS-SAFE-API-714: an envelope that is present must be valid, and
  -- preserved bytes need one (no empty, partial or NULL-digest seal is stored).
  IF coalesce(jsonb_typeof(p_evidence->'envelope'), 'null') <> 'null'
     AND NOT public.known_content_seal_envelope_valid_v1(p_evidence->'envelope') THEN
    RAISE EXCEPTION 'evidence_envelope_invalid';
  END IF;
  IF v_preserved AND NOT public.known_content_seal_envelope_valid_v1(p_evidence->'envelope') THEN
    RAISE EXCEPTION 'evidence_envelope_invalid';
  END IF;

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
    p_evidence->>'bucket',
    p_evidence->>'objectKey',
    CASE WHEN jsonb_typeof(p_evidence->'envelope') = 'object' THEN p_evidence->'envelope' END,
    v_until);

  -- The owner alert is part of the same transaction (iMac review PS-SAFE-API-712):
  -- the outbox row exists exactly when the match is recorded.
  INSERT INTO public.child_safety_known_content_alerts (evidence_id, kind)
  VALUES (p_evidence_id, CASE WHEN v_test THEN 'vendor_test' ELSE 'match' END)
  ON CONFLICT (evidence_id) DO NOTHING;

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
-- iMac review PS-SAFE-API-713: the audited export returns every reporting
-- fact the runbook needs (account snapshot, uploader, provider classification
-- and hashes, upload context, digest, coarse address), never the bytes: the
-- material stays sealed in the bucket and opens only offline with the owner's key.
DROP FUNCTION IF EXISTS public.export_known_content_evidence_v1(uuid, uuid, uuid, text);
CREATE FUNCTION public.export_known_content_evidence_v1(
  p_evidence_id uuid, p_actor uuid, p_session_ref uuid, p_purpose text
) RETURNS TABLE (evidence_id uuid, case_reference text, detected_at timestamptz, uploader_user_id bigint, account_snapshot jsonb,
                 provider text, providers text[], classification text, match_type text, provider_match jsonb,
                 surface text, verse_id text, conversation_id text, intent text,
                 content_sha256 text, mime text, media_class text, size_bytes bigint, coarse_address text,
                 bytes_preserved boolean, evidence_bucket text, evidence_object_key text, seal jsonb, preserve_until timestamptz)
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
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
  RETURN QUERY SELECT e.evidence_id, e.case_reference, e.detected_at, e.uploader_user_id, e.account_snapshot,
    e.provider, e.providers, e.classification, e.match_type, e.provider_match,
    e.surface, e.verse_id, e.conversation_id, e.intent,
    e.content_sha256, e.mime, e.media_class, e.size_bytes, e.coarse_address,
    e.bytes_preserved, e.evidence_bucket, e.evidence_object_key, e.seal, e.preserve_until;
END $function$;

-- 4b ─────────────────────────────────────────────────────────────────────────
-- Recovery and alert functions (iMac review PS-SAFE-API-710/711/712).

-- Status-first recovery: has this evidence id been recorded? Also the
-- admission stage's readiness probe (an unapplied migration holds uploads).
CREATE OR REPLACE FUNCTION public.known_content_match_status_v1(p_evidence_id uuid)
  RETURNS TABLE (recorded boolean, case_reference text, bytes_preserved boolean, vendor_test boolean, suspended boolean)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT true, e.case_reference, e.bytes_preserved, e.vendor_test, (NOT e.vendor_test AND e.uploader_user_id IS NOT NULL)
    FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id
  UNION ALL
  SELECT false, NULL::text, false, false, false
   WHERE NOT EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e WHERE e.evidence_id = p_evidence_id);
$function$;

-- Bytes that reached the bucket after the record: mark them preserved and hold
-- the object, only when the ciphertext digest matches the recorded seal.
CREATE OR REPLACE FUNCTION public.mark_known_content_bytes_preserved_v1(p_evidence_id uuid, p_ciphertext_sha256 text)
  RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE e public.child_safety_known_content_evidence;
BEGIN
  -- iMac review PS-SAFE-API-714: a NULL or malformed digest is refused before
  -- anything else, and the comparison must be explicitly true, also for a row
  -- that is already marked.
  IF p_ciphertext_sha256 IS NULL OR p_ciphertext_sha256 !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'evidence_digest_invalid'; END IF;
  SELECT * INTO e FROM public.child_safety_known_content_evidence x WHERE x.evidence_id = p_evidence_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'evidence_not_found'; END IF;
  IF e.vendor_test THEN RAISE EXCEPTION 'vendor_test_is_not_evidence'; END IF;
  IF NOT public.known_content_seal_envelope_valid_v1(e.seal) OR e.evidence_bucket IS NULL OR e.evidence_object_key IS NULL THEN
    RAISE EXCEPTION 'evidence_not_sealed';
  END IF;
  IF (public.known_content_seal_digest_v1(e.seal) = p_ciphertext_sha256) IS NOT TRUE THEN RAISE EXCEPTION 'evidence_digest_mismatch'; END IF;
  IF e.bytes_preserved THEN RETURN true; END IF;
  UPDATE public.child_safety_known_content_evidence SET bytes_preserved = true WHERE evidence_id = p_evidence_id;
  INSERT INTO public.child_safety_preserved_media (case_reference, bucket, object_key, preserved_at, preserve_until)
  VALUES (e.case_reference, e.evidence_bucket, e.evidence_object_key, clock_timestamp(),
          greatest(e.preserve_until, clock_timestamp() + interval '1 year'))
  ON CONFLICT DO NOTHING;
  RETURN true;
END $function$;

-- The alert outbox: claim due rows under a lease (bounded exponential backoff)...
CREATE OR REPLACE FUNCTION public.claim_known_content_alerts_v1(p_limit integer)
  RETURNS TABLE (alert_id bigint, evidence_id uuid, case_reference text, kind text, detected_at timestamptz,
                 provider text, bytes_preserved boolean, suspended boolean, attempts integer)
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT a.alert_id FROM public.child_safety_known_content_alerts a
     WHERE a.sent_at IS NULL AND a.failed_at IS NULL AND a.next_attempt_at <= clock_timestamp()
     ORDER BY a.created_at
     LIMIT greatest(1, least(coalesce(p_limit, 10), 50))
     FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.child_safety_known_content_alerts a
       SET attempts = a.attempts + 1,
           next_attempt_at = clock_timestamp() + make_interval(secs => least(3600, 30 * power(2, a.attempts)::int))
      FROM due WHERE a.alert_id = due.alert_id
    RETURNING a.alert_id, a.evidence_id, a.kind, a.attempts
  )
  SELECT c.alert_id, c.evidence_id, e.case_reference, c.kind, e.detected_at, e.provider, e.bytes_preserved,
         (NOT e.vendor_test AND e.uploader_user_id IS NOT NULL), c.attempts
    FROM claimed c JOIN public.child_safety_known_content_evidence e ON e.evidence_id = c.evidence_id;
END $function$;

-- ...and finish each as sent, or as failed once 8 attempts are spent.
CREATE OR REPLACE FUNCTION public.finish_known_content_alert_v1(p_alert_id bigint, p_sent boolean, p_failure text)
  RETURNS text LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_state text;
BEGIN
  IF p_sent THEN
    UPDATE public.child_safety_known_content_alerts SET sent_at = coalesce(sent_at, clock_timestamp()), last_failure = NULL
     WHERE alert_id = p_alert_id;
  ELSE
    UPDATE public.child_safety_known_content_alerts
       SET last_failure = CASE WHEN p_failure ~ '^[a-z0-9_]{1,60}$' THEN p_failure ELSE 'send_failed' END,
           failed_at = CASE WHEN attempts >= 8 THEN clock_timestamp() ELSE failed_at END
     WHERE alert_id = p_alert_id AND sent_at IS NULL;
  END IF;
  SELECT CASE WHEN sent_at IS NOT NULL THEN 'sent' WHEN failed_at IS NOT NULL THEN 'failed' ELSE 'pending' END
    INTO v_state FROM public.child_safety_known_content_alerts WHERE alert_id = p_alert_id;
  RETURN v_state;
END $function$;

-- The portal's view of alert delivery per case (state and attempts only).
CREATE OR REPLACE FUNCTION public.known_content_alert_states_v1(p_cases text[])
  RETURNS TABLE (case_reference text, alert_state text, attempts integer)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT e.case_reference,
         CASE WHEN a.sent_at IS NOT NULL THEN 'sent' WHEN a.failed_at IS NOT NULL THEN 'failed' ELSE 'pending' END,
         a.attempts
    FROM public.child_safety_known_content_evidence e
    JOIN public.child_safety_known_content_alerts a ON a.evidence_id = e.evidence_id
   WHERE e.case_reference = ANY (p_cases);
$function$;

-- The hold at the database (iMac review, rollback hold condition): no code
-- version, rolled back or not, can delete an account whose known-content
-- evidence is under its hold. The account purge, the root erase path and any
-- direct delete all stop here with child_safety_legal_hold.
CREATE OR REPLACE FUNCTION public.child_safety_hold_guard_v1()
  RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence e
              WHERE e.uploader_user_id = OLD.id AND NOT e.vendor_test AND e.preserve_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'child_safety_legal_hold' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $function$;
DROP TRIGGER IF EXISTS rora_child_safety_hold_guard ON public.rora;
CREATE TRIGGER rora_child_safety_hold_guard BEFORE DELETE ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.child_safety_hold_guard_v1();

REVOKE ALL ON FUNCTION public.record_known_content_match_v1(uuid, bigint, jsonb, jsonb),
                       public.account_child_safety_hold_v1(bigint),
                       public.export_known_content_evidence_v1(uuid, uuid, uuid, text),
                       public.known_content_match_status_v1(uuid),
                       public.mark_known_content_bytes_preserved_v1(uuid, text),
                       public.claim_known_content_alerts_v1(integer),
                       public.finish_known_content_alert_v1(bigint, boolean, text),
                       public.known_content_alert_states_v1(text[]),
                       public.child_safety_hold_guard_v1(),
                       public.known_content_seal_envelope_valid_v1(jsonb),
                       public.known_content_seal_digest_v1(jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.export_known_content_evidence_v1(uuid, uuid, uuid, text), public.child_safety_hold_guard_v1() FROM service_role;
GRANT EXECUTE ON FUNCTION public.record_known_content_match_v1(uuid, bigint, jsonb, jsonb),
                          public.account_child_safety_hold_v1(bigint),
                          public.known_content_match_status_v1(uuid),
                          public.mark_known_content_bytes_preserved_v1(uuid, text),
                          public.claim_known_content_alerts_v1(integer),
                          public.finish_known_content_alert_v1(bigint, boolean, text),
                          public.known_content_alert_states_v1(text[])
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
