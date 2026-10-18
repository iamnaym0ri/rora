-- MAIN-B5 C5-6.7 (B5-06.7), owner decision 2026-10-18 ~01:30Z, CSAM path
-- option A, part (3): Remove on a CSAM report hides the content from every user
-- but PRESERVES the original text, media and account/upload metadata in
-- restricted storage, with no hard delete and no purge, for at least one year
-- (18 U.S.C. 2258A(h) preservation expectation; one year now).
--
-- WHAT EXISTS AND STAYS: child_safety_cases (one open case per subject, the
-- NCMEC reference and date recorded by record_child_safety_report_v1) and
-- safety_media_holds (holds tied to a RECORDED external report: its rows need
-- reported_at, so it cannot hold evidence at removal time, before a report).
--
-- WHAT THIS ADDS:
--   1. child_safety_preservations: one snapshot per (case, subject), written
--      once and never overwritten. The subject row as it was (to_jsonb), the
--      author's account metadata (no password, no birth date), and the upload
--      metadata of every object the subject references.
--   2. child_safety_preserved_media: the objects whose bytes must not be
--      deleted, with preserve_until.
--   3. preserve_child_safety_report_subject_v1(case, actor, report): the only
--      writer. SECURITY DEFINER; re-checks an active root/admin actor, an open
--      case, and a CSAM-coded report on exactly that subject. Under each
--      object's storage fence it refuses ('preservation_object_removal_started')
--      if that object's removal has already begun or it is marked deleted, so a
--      returned date always means every referenced original is held.
--   4. child_safety_preservation_status_v1(cases): case, preserve_until and
--      object count only (no content), for the portal.
--   5. begin_media_storage_removal_v1, the single gate every byte deletion
--      passes (account purge, thread cleanup, unreferenced objects), also
--      refuses an object preserved here, with the same error it uses for a
--      safety hold ('media_safety_evidence_hold'). Patched from the LIVE
--      definition: the existing hold check (2 occurrences, before and after the
--      storage fence lock) is followed by the same check on the new table.
--      Refuses (changes nothing) if the definition drifted.
--
-- RESTRICTED: RLS on, no policy, and no privilege for anon, authenticated or
-- service_role on either table: the API cannot read a snapshot at all; only the
-- functions above (and the database owner) touch them. Nothing prunes these
-- rows: retention past one year is a later, deliberate owner decision.
--
-- SENSITIVITY: moderation/child-safety audit storage (AGENTS.md: sensitive;
-- owner-approved as part of option A). New tables and functions; one existing
-- function gains a refusal (stricter only). No existing row is rewritten; no
-- existing RLS or grant changes.
-- Rollback: MAIN_B5_2026-10-18_child_safety_preservation.rollback.sql (refuses
-- while any preservation row exists).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.child_safety_preservations (
  case_reference text NOT NULL REFERENCES public.child_safety_cases(case_reference),
  subject_type text NOT NULL CHECK (subject_type IN ('post', 'comment')),
  subject_id text NOT NULL CHECK (subject_id ~ '^[1-9][0-9]{0,18}$'),
  content_report_id uuid NOT NULL,
  preserved_by uuid NOT NULL REFERENCES public.privileged_accounts(id),
  preserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  preserve_until timestamptz NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  PRIMARY KEY (case_reference, subject_type, subject_id),
  CONSTRAINT child_safety_preservations_one_year CHECK (preserve_until >= preserved_at + interval '1 year')
);
COMMENT ON TABLE public.child_safety_preservations IS
  'MAIN-B5 C5-6.7: restricted evidence snapshot taken when a CSAM report is removed. Written once by preserve_child_safety_report_subject_v1; never pruned automatically.';

CREATE TABLE IF NOT EXISTS public.child_safety_preserved_media (
  case_reference text NOT NULL REFERENCES public.child_safety_cases(case_reference),
  bucket text NOT NULL,
  object_key text NOT NULL,
  preserved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  preserve_until timestamptz NOT NULL,
  PRIMARY KEY (case_reference, bucket, object_key),
  CONSTRAINT child_safety_preserved_media_one_year CHECK (preserve_until >= preserved_at + interval '1 year')
);
CREATE INDEX IF NOT EXISTS child_safety_preserved_media_object_idx
  ON public.child_safety_preserved_media (bucket, object_key, preserve_until);

ALTER TABLE public.child_safety_preservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.child_safety_preserved_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.child_safety_preservations, public.child_safety_preserved_media FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.preserve_child_safety_report_subject_v1(p_case text, p_actor uuid, p_report uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c public.child_safety_cases%ROWTYPE;
  r public.content_reports%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_until timestamptz := clock_timestamp() + interval '1 year';
  v_content jsonb;
  v_author bigint;
  v_account jsonb;
  v_media jsonb;
  v_existing timestamptz;
  v_fence text;
  v_deleted timestamptz;
  o record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM privileged_accounts WHERE id = p_actor AND status = 'active' AND tier IN ('root', 'admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  SELECT * INTO c FROM child_safety_cases WHERE case_reference = p_case FOR UPDATE;
  IF NOT FOUND OR c.state IN ('resolved', 'closed_no_escalation') THEN RAISE EXCEPTION 'case_not_found'; END IF;
  SELECT * INTO r FROM content_reports WHERE id = p_report;
  IF NOT FOUND OR r.subject_type IS DISTINCT FROM c.subject_type OR r.subject_id::text IS DISTINCT FROM c.subject_id
     OR r.reason_code NOT IN ('csam', 'csam_match', 'csam_uncertain', 'csam_suspected_derived', 'child_safety_review_priority') THEN
    RAISE EXCEPTION 'preservation_report_mismatch';
  END IF;
  IF c.subject_type NOT IN ('post', 'comment') OR c.subject_id !~ '^[1-9][0-9]{0,18}$' THEN
    RAISE EXCEPTION 'preservation_subject_unsupported';
  END IF;

  -- The first snapshot is the original; a repeat returns its date unchanged.
  SELECT preserve_until INTO v_existing FROM child_safety_preservations
   WHERE case_reference = p_case AND subject_type = c.subject_type AND subject_id = c.subject_id;
  IF FOUND THEN RETURN v_existing; END IF;

  IF c.subject_type = 'post' THEN
    SELECT to_jsonb(p), p.user_id INTO v_content, v_author FROM rora_posts p WHERE p.id = c.subject_id::bigint;
  ELSE
    SELECT to_jsonb(k), k.user_id INTO v_content, v_author FROM rora_comments k WHERE k.id = c.subject_id::bigint;
  END IF;
  IF v_content IS NULL THEN RAISE EXCEPTION 'preservation_subject_unavailable'; END IF;

  SELECT jsonb_build_object('id', a.id, 'username', a.username, 'name', a.name, 'email', a.email, 'email_enc', a.email_enc,
           'email_verified', a.email_verified, 'created_via', a.created_via, 'created_at', a.created_at,
           'last_login_at', a.last_login_at, 'age_band', a.age_band, 'is_minor', a.is_minor)
    INTO v_account FROM rora a WHERE a.id = v_author;

  v_media := '[]'::jsonb;
  FOR o IN
    SELECT DISTINCT ref.bucket, ref.object_key, ref.active, ref.owner_user_id AS reference_owner,
           m.id AS media_id, m.owner_user_id, m.created_at, m.provenance, m.audience, m.deleted_at
      FROM media_storage_references ref
      LEFT JOIN owned_media_objects m ON m.bucket = ref.bucket AND m.object_key = ref.object_key
     WHERE ref.source_table = CASE c.subject_type WHEN 'post' THEN 'rora_posts' ELSE 'rora_comments' END
       AND ref.source_id = c.subject_id
     ORDER BY ref.bucket, ref.object_key
  LOOP
    -- Take the object's storage fence (the same row lock
    -- begin_media_storage_removal_v1 takes), then decide from what is
    -- committed now. An object whose removal already began, or that is marked
    -- deleted, cannot be guaranteed: refuse the whole preservation (review R7).
    -- The raise rolls back every row this call wrote, earlier objects included,
    -- and an in-flight removal is left exactly as it was.
    v_fence := touch_media_fence_v1(o.bucket, o.object_key);
    SELECT m.deleted_at INTO v_deleted FROM owned_media_objects m
     WHERE m.bucket = o.bucket AND m.object_key = o.object_key;
    IF v_fence IS DISTINCT FROM 'live' OR v_deleted IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'preservation_object_removal_started',
        DETAIL = format('fence=%s deleted=%s', COALESCE(v_fence, 'none'), v_deleted IS NOT NULL);
    END IF;
    INSERT INTO child_safety_preserved_media(case_reference, bucket, object_key, preserved_at, preserve_until)
    VALUES (p_case, o.bucket, o.object_key, v_now, v_until) ON CONFLICT DO NOTHING;
    v_media := v_media || jsonb_build_array(jsonb_build_object(
      'bucket', o.bucket, 'object_key', o.object_key, 'reference_active', o.active, 'media_id', o.media_id,
      'owner_user_id', COALESCE(o.owner_user_id, o.reference_owner), 'uploaded_at', o.created_at,
      'provenance', o.provenance, 'audience', o.audience, 'fence_state', v_fence));
  END LOOP;

  INSERT INTO child_safety_preservations(case_reference, subject_type, subject_id, content_report_id, preserved_by,
    preserved_at, preserve_until, snapshot)
  VALUES (p_case, c.subject_type, c.subject_id, p_report, p_actor, v_now, v_until, jsonb_build_object(
    'v', 1, 'subject', v_content, 'account', v_account, 'media', v_media,
    'report', jsonb_build_object('id', r.id, 'reason_code', r.reason_code, 'created_at', r.created_at)));
  RETURN v_until;
END;
$function$;

CREATE OR REPLACE FUNCTION public.child_safety_preservation_status_v1(p_cases text[])
RETURNS TABLE(case_reference text, preserve_until timestamptz, media_count integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p.case_reference, max(p.preserve_until),
         (SELECT count(*)::integer FROM child_safety_preserved_media m WHERE m.case_reference = p.case_reference)
    FROM child_safety_preservations p
   WHERE p.case_reference = ANY (COALESCE(p_cases, '{}'::text[]))
   GROUP BY p.case_reference;
$function$;

REVOKE ALL ON FUNCTION public.preserve_child_safety_report_subject_v1(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.child_safety_preservation_status_v1(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.preserve_child_safety_report_subject_v1(text, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.child_safety_preservation_status_v1(text[]) TO service_role;

-- The byte-removal gate also honours preserved media (patched from the live
-- definition; everything else, including owner, ACL and SECURITY DEFINER, is
-- kept by CREATE OR REPLACE).
DO $patch$
DECLARE
  def text := pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure);
  hold_check constant text := 'IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;';
  preserved_check constant text := 'IF EXISTS(SELECT 1 FROM child_safety_preserved_media WHERE bucket=p_bucket AND object_key=p_key AND preserve_until>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;';
  holds int := (length(def) - length(replace(def, hold_check, ''))) / length(hold_check);
  preserved int := (length(def) - length(replace(def, preserved_check, ''))) / length(preserved_check);
BEGIN
  IF preserved = 2 AND holds = 2 THEN
    RAISE NOTICE 'begin_media_storage_removal_v1 already honours child_safety_preserved_media';
  ELSIF preserved = 0 AND holds = 2 THEN
    EXECUTE replace(def, hold_check, hold_check || E'\n ' || preserved_check);
  ELSE
    RAISE EXCEPTION USING ERRCODE = 'P0001',
      MESSAGE = format('begin_media_storage_removal_v1 drifted (hold checks %s, preserved checks %s); refusing', holds, preserved);
  END IF;
END
$patch$;

COMMIT;
