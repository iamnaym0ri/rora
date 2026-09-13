-- Protected fields, step 2 of 2 — PREPARED, NOT APPLIED.
--
-- Apply only after: (1) 2026-09-13_protected_fields.sql is live, (2) the
-- backend that writes sealed copies is DEPLOYED in RORA_PROTECTED_FIELDS=dual,
-- (3) `protectedFieldsBackfill.mjs` reports every row sealed, (4) a fresh
-- recovery point restores. Then this file, then RORA_PROTECTED_FIELDS=sealed,
-- then the plaintext retirement (a later, separate statement per column, once
-- `protected_fields_progress_v1()` shows zero plaintext rows and the legacy
-- shell login is retired).
--
-- It replaces every SQL object that still reads the plaintext birthday or
-- joins on the plaintext address, so age enforcement keeps working when the
-- date column is NULL for converted rows:
--
--   protective_age_v2         minor flag first, plaintext date as fallback, NULL ⇒ protective
--   guard_age_settings_v1     reads the flag through protective_age_v2
--   require_registration_birthday_v1   a row without a plaintext date must carry a
--                             sealed copy AND derivatives, and the derivatives
--                             must not say under_16
--   reapply_age_privacy_v1    fires on an EFFECTIVE change of the birthday (a
--                             correction), never on the act of sealing
--   validate_birth_date_v1    the one place a supplied date is checked against
--                             the derivatives the caller computed from it
--   save_user_v2              inserts sealed columns; the date is validated,
--                             not stored
--   review_account_birthday_v2 / correct_queued_eligibility_closure_v2
--                             operator corrections write sealed columns
--   record_signup_eligibility_v1   the pending-signup join uses the index
--   admin_privacy_candidates_internal_v1   accepts the address from the
--                             (root-gated) caller, since a substring search
--                             cannot run over a ciphertext
--   rora_birth_date_eligible  also covers the sealed representation
BEGIN;

CREATE OR REPLACE FUNCTION public.protective_age_v2(p_is_minor boolean, b date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = 'pg_catalog', 'public' AS $$
  SELECT CASE WHEN p_is_minor IS NOT NULL THEN p_is_minor ELSE public.protective_age_v1(b) END;
$$;

CREATE OR REPLACE FUNCTION public.age_band_v1(b date, p_today date DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = 'pg_catalog' AS $$
  SELECT CASE
    WHEN b IS NULL THEN NULL
    ELSE (SELECT CASE WHEN y < 16 THEN 'under_16' WHEN y < 18 THEN '16_17' WHEN y < 25 THEN '18_24' WHEN y < 35 THEN '25_34'
                      WHEN y < 45 THEN '35_44' WHEN y < 55 THEN '45_54' ELSE '55_plus' END
          FROM (SELECT extract(year FROM p_today) - extract(year FROM b)
                       - CASE WHEN to_char(p_today, 'MM-DD') < to_char(b, 'MM-DD') THEN 1 ELSE 0 END AS y) t)
  END;
$$;

-- The supplied date is validated exactly as before, and the derivatives the
-- caller sealed alongside it must agree with the date. Nothing is stored here.
CREATE OR REPLACE FUNCTION public.validate_birth_date_v1(p_birth_date date, p_age_band text, p_is_minor boolean)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = 'public' AS $$
DECLARE today date := (clock_timestamp() AT TIME ZONE 'UTC')::date; band text;
BEGIN
  IF p_birth_date IS NULL OR p_birth_date < date '1900-01-01' OR p_birth_date > today THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
  band := age_band_v1(p_birth_date, today);
  IF band = 'under_16' THEN RAISE EXCEPTION 'age_requirement_not_met'; END IF;
  IF p_age_band IS DISTINCT FROM band OR p_is_minor IS DISTINCT FROM (band IN ('under_16', '16_17')) THEN
    RAISE EXCEPTION 'age_derivatives_mismatch';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.require_registration_birthday_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path = 'public' AS $$
DECLARE today date := (clock_timestamp() AT TIME ZONE 'UTC')::date; years integer;
BEGIN
  IF NEW.birth_date IS NULL THEN
    -- The sealed representation: a ciphertext plus the derivatives that
    -- age enforcement reads. Without both there is no birthday.
    IF NEW.birth_date_enc IS NULL OR NEW.age_band IS NULL OR NEW.is_minor IS NULL THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
    IF NEW.age_band = 'under_16' THEN RAISE EXCEPTION 'age_requirement_not_met'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.birth_date < date '1900-01-01' OR NEW.birth_date > today THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
  years = extract(year FROM today) - extract(year FROM NEW.birth_date)
    - CASE WHEN to_char(today, 'MM-DD') < to_char(NEW.birth_date, 'MM-DD') THEN 1 ELSE 0 END;
  IF years < 16 THEN RAISE EXCEPTION 'age_requirement_not_met'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.guard_age_settings_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'pg_catalog', 'public' AS $$
DECLARE protected boolean; baseline jsonb; p text; parts text[]; old_value jsonb; next_value jsonb;
BEGIN
 SELECT public.protective_age_v2(is_minor, birth_date) INTO protected FROM public.rora WHERE id=NEW.user_id;
 protected:=coalesce(protected,true);
 baseline:=public.protective_settings_v1(NEW.settings);
 FOREACH p IN ARRAY ARRAY['privacy.profileVisibility','privacy.linkedAccountsVisibility','privacy.directMessagePolicy','privacy.friendRequestPolicy',
 'verseSystem.data.allowPersonalization','verseSystem.data.allowTasteLearning','verseSystem.data.allowCooccurrenceLearning'] LOOP
  IF NOT protected AND p<>'privacy.linkedAccountsVisibility' THEN CONTINUE; END IF;
  parts:=string_to_array(p,'.');next_value:=NEW.settings #> parts;
  IF next_value IS NULL OR (TG_OP='INSERT' AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value)) THEN
   IF parts[1]='privacy' THEN NEW.settings:=NEW.settings||jsonb_build_object('privacy',coalesce(NEW.settings->'privacy','{}')||jsonb_build_object(parts[2],baseline #> parts));
   ELSE NEW.settings:=NEW.settings||jsonb_build_object('verseSystem',coalesce(NEW.settings->'verseSystem','{}')||jsonb_build_object('data',coalesce(NEW.settings #> '{verseSystem,data}','{}')||jsonb_build_object(parts[3],false))); END IF;
  ELSIF next_value IS DISTINCT FROM (baseline #> parts) AND NOT EXISTS(SELECT 1 FROM public.privacy_choices WHERE user_id=NEW.user_id AND path=p AND value=next_value) THEN
   IF TG_OP='UPDATE' AND next_value IS DISTINCT FROM (OLD.settings #> parts) THEN RAISE EXCEPTION 'privacy_choice_required' USING ERRCODE='42501'; END IF;
  END IF;
 END LOOP;
 RETURN NEW;
END $$;

-- A correction is an EFFECTIVE change of the birthday: the plaintext replaced
-- by another plaintext, a sealed value replaced by another sealed value, or
-- the protective status flipping. Sealing an existing date (plaintext kept or
-- retired, ciphertext added) is not a correction and must not wipe a teen's
-- deliberate choices.
CREATE OR REPLACE FUNCTION public.reapply_age_privacy_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'pg_catalog', 'public' AS $$
DECLARE changed boolean;
BEGIN
 changed := (OLD.birth_date IS NOT NULL AND NEW.birth_date IS NOT NULL AND NEW.birth_date IS DISTINCT FROM OLD.birth_date)
   OR (OLD.birth_date_enc IS NOT NULL AND NEW.birth_date_enc IS NOT NULL AND NEW.birth_date_enc IS DISTINCT FROM OLD.birth_date_enc)
   OR (public.protective_age_v2(NEW.is_minor, NEW.birth_date) IS DISTINCT FROM public.protective_age_v2(OLD.is_minor, OLD.birth_date));
 IF changed AND public.protective_age_v2(NEW.is_minor, NEW.birth_date) THEN
  DELETE FROM public.privacy_choices WHERE user_id=NEW.id;
  UPDATE public.rora_main_settings SET settings=public.protective_settings_v1(settings),updated_at=clock_timestamp() WHERE user_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS corrected_age_privacy ON public.rora;
CREATE TRIGGER corrected_age_privacy AFTER UPDATE OF birth_date, birth_date_enc, is_minor ON public.rora
  FOR EACH ROW EXECUTE FUNCTION public.reapply_age_privacy_v1();

-- Registration with sealed columns. The date is validated and discarded.
CREATE OR REPLACE FUNCTION public.save_user_v2(
  p_username text, p_password text, p_name text,
  p_email_enc text, p_email_bidx text,
  p_birth_date date, p_birth_date_enc text, p_age_band text, p_is_minor boolean)
RETURNS TABLE(id integer, username text, name text)
LANGUAGE plpgsql SET search_path = 'public' AS $$
DECLARE v_user public.rora%rowtype;
BEGIN
  IF p_email_enc IS NULL OR p_email_bidx IS NULL OR p_birth_date_enc IS NULL THEN RAISE EXCEPTION 'sealed_columns_required'; END IF;
  PERFORM validate_birth_date_v1(p_birth_date, p_age_band, p_is_minor);
  INSERT INTO public.rora (username, name, email, email_enc, email_bidx, password, birth_date, birth_date_enc, age_band, is_minor)
    VALUES (p_username, COALESCE(NULLIF(p_name, ''), p_username), NULL, p_email_enc, p_email_bidx, p_password, NULL, p_birth_date_enc, p_age_band, p_is_minor)
    RETURNING * INTO v_user;
  INSERT INTO public.user_profiles (user_id) VALUES (v_user.id);
  RETURN QUERY SELECT v_user.id, v_user.username::text, v_user.name::text;
END $$;

CREATE OR REPLACE FUNCTION public.review_account_birthday_v2(p_user_id bigint, p_birth_date date, p_birth_date_enc text, p_age_band text, p_is_minor boolean, p_reference uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
 IF p_reference IS NULL OR p_birth_date_enc IS NULL THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
 PERFORM validate_birth_date_v1(p_birth_date, p_age_band, p_is_minor);
 UPDATE rora SET birth_date=NULL, birth_date_enc=p_birth_date_enc, age_band=p_age_band, is_minor=p_is_minor,
  eligibility_review_required=false, eligibility_review_reason=NULL, eligibility_review_started_at=NULL, eligibility_review_reference=NULL
 WHERE id=p_user_id AND eligibility_review_reference=p_reference AND eligibility_review_required
  AND NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'));
 RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.correct_queued_eligibility_closure_v2(p_user_id bigint, p_birth_date date, p_birth_date_enc text, p_age_band text, p_is_minor boolean, p_reference uuid, p_case_ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE r account_deletion_requests%ROWTYPE; a rora%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 SELECT * INTO a FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND OR NOT a.eligibility_review_required OR a.eligibility_review_reference IS DISTINCT FROM p_reference THEN RETURN false; END IF;
 SELECT * INTO r FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging') FOR UPDATE;
 IF NOT FOUND OR r.status<>'pending' OR NOT r.forced OR r.reason_code NOT IN ('confirmed_under_13','confirmed_under_16')
  OR p_case_ref IS NULL OR r.plan_snapshot->>'caseReference' IS DISTINCT FROM p_case_ref THEN RETURN false; END IF;
 UPDATE account_deletion_requests SET status='cancelled',cancelled_at=clock_timestamp(),claim_token=NULL,lease_until=NULL WHERE id=r.id;
 IF NOT review_account_birthday_v2(p_user_id,p_birth_date,p_birth_date_enc,p_age_band,p_is_minor,p_reference) THEN RAISE EXCEPTION 'correction_not_applied'; END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 WITH restored AS (
  UPDATE verses v SET status=d.prior_status FROM verse_dormancy_records d
  WHERE d.deletion_request_id=r.id AND d.resolved_at IS NULL AND NOT d.independently_changed
   AND v.verse_id=d.verse_id AND v.owner_user_id=p_user_id AND NOT v.is_predefined AND v.status='archived'
   AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='verse' AND s.subject_id=v.verse_id::text AND s.visibility_state<>'visible')
  RETURNING v.verse_id
 ) INSERT INTO account_lifecycle_notices(request_id,verse_id,recipient_id,event)
 SELECT DISTINCT r.id,v.verse_id,m.user_id,'reopened' FROM restored v JOIN verse_memberships m ON m.verse_id=v.verse_id
 WHERE m.user_id<>p_user_id AND m.status<>'inactive' ON CONFLICT DO NOTHING;
 UPDATE verse_dormancy_records SET resolved_at=clock_timestamp(),resolution='deletion_cancelled'
 WHERE deletion_request_id=r.id AND resolved_at IS NULL;
 RETURN true;
END $$;

-- The pending-signup join, through the index (and the plaintext, transitionally).
CREATE OR REPLACE FUNCTION public.record_signup_eligibility_v1(p_key text, p_birth_hash text, p_rejected boolean)
RETURNS SETOF signup_eligibility_decisions LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
DECLARE r signup_eligibility_decisions%ROWTYPE;
BEGIN
 IF p_rejected IS NULL OR (NOT p_rejected AND p_birth_hash IS NULL) THEN RAISE EXCEPTION 'invalid_eligibility_decision'; END IF;
 INSERT INTO signup_eligibility_decisions AS old(session_key,state,birth_hash,expires_at)
 VALUES(p_key,CASE WHEN p_rejected THEN 'rejected' ELSE 'eligible' END,
  CASE WHEN p_rejected THEN NULL ELSE p_birth_hash END,
  clock_timestamp()+CASE WHEN p_rejected THEN interval '24 hours' ELSE interval '30 minutes' END)
 ON CONFLICT(session_key) DO UPDATE SET
  state=CASE WHEN p_rejected OR (old.state='rejected' AND old.expires_at>clock_timestamp()) THEN 'rejected' ELSE 'eligible' END,
  birth_hash=CASE WHEN p_rejected OR (old.state='rejected' AND old.expires_at>clock_timestamp()) THEN NULL
    WHEN old.expires_at>clock_timestamp() THEN old.birth_hash ELSE p_birth_hash END,
  expires_at=CASE WHEN old.state='rejected' AND old.expires_at>clock_timestamp() THEN old.expires_at
    WHEN p_rejected THEN clock_timestamp()+interval '24 hours'
    WHEN old.expires_at>clock_timestamp() THEN old.expires_at ELSE clock_timestamp()+interval '30 minutes' END
 RETURNING * INTO r;
 IF r.state='rejected' AND r.pending_token IS NOT NULL THEN
  DELETE FROM email_verification_codes c WHERE c.purpose='signup' AND EXISTS (
    SELECT 1 FROM pending_signups p WHERE p.token=r.pending_token
      AND ((p.email_bidx IS NOT NULL AND c.email_bidx=p.email_bidx) OR (p.email IS NOT NULL AND c.email=p.email)));
  DELETE FROM pending_signups WHERE token=r.pending_token;
  UPDATE signup_eligibility_decisions SET pending_token=NULL WHERE session_key=p_key RETURNING * INTO r;
 END IF;
 RETURN NEXT r;
END $$;

-- The root-gated privacy review passes the address it opened; the function
-- never reads a ciphertext as an address.
CREATE OR REPLACE FUNCTION public.admin_privacy_candidates_internal_v1(p_user bigint, p_email text DEFAULT NULL)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = 'public', 'extensions' AS $$
DECLARE handle text; address text; full_name text;
BEGIN
 SELECT username,coalesce(p_email,email),name INTO handle,address,full_name FROM rora WHERE id=p_user;
 RETURN QUERY SELECT jsonb_build_object('kind','note','key',n.id::text,'record',to_jsonb(n),'hash',encode(extensions.digest(to_jsonb(n)::text,'sha256'),'hex'))
 FROM user_case_notes n WHERE n.user_id=p_user
  OR (length(handle)>=3 AND strpos(lower(n.body),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(n.body),lower(address))>0)
  OR (length(full_name)>=4 AND strpos(lower(n.body),lower(full_name))>0)
  OR n.author_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='note' AND c.record_key=n.id::text AND p_user=ANY(c.subject_ids));
 RETURN QUERY SELECT jsonb_build_object('kind','audit','key',a.id::text,'record',to_jsonb(a),'hash',encode(extensions.digest(to_jsonb(a)::text,'sha256'),'hex'))
 FROM privilege_audit_log a WHERE (a.target_type='user' AND a.target_id=p_user::text)
  OR admin_json_mentions_subject_v1(a.payload,p_user,handle,address,full_name)
  OR admin_json_mentions_subject_v1(a.control_plane_actor,p_user,handle,address,full_name)
  OR a.actor_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR a.payload @> jsonb_build_object('userId',p_user) OR a.payload @> jsonb_build_object('user_id',p_user)
  OR a.payload @> jsonb_build_object('userId',p_user::text) OR a.payload @> jsonb_build_object('user_id',p_user::text)
  OR (length(handle)>=3 AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(address))>0)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='audit' AND c.record_key=a.id::text AND p_user=ANY(c.subject_ids));
 RETURN QUERY SELECT jsonb_build_object('kind','audience','key',d.day::text,'record',jsonb_build_object('day',d.day,'activity_recorded',d.activity_recorded,'review','restricted historical aggregate; individual contribution not recoverable'),
 'hash',encode(extensions.digest(to_jsonb(d)::text,'sha256'),'hex')) FROM platform_audience_daily d;
END $$;

ALTER TABLE public.rora DROP CONSTRAINT IF EXISTS rora_birth_date_eligible;
ALTER TABLE public.rora ADD CONSTRAINT rora_birth_date_eligible
  CHECK ((birth_date IS NULL OR (birth_date >= date '1900-01-01' AND birth_date <= (CURRENT_DATE - interval '16 years')::date))
     AND (birth_date_enc IS NULL OR (age_band IS NOT NULL AND age_band <> 'under_16' AND is_minor IS NOT NULL)));

REVOKE ALL ON FUNCTION public.save_user_v2(text,text,text,text,text,date,text,text,boolean),
  public.review_account_birthday_v2(bigint,date,text,text,boolean,uuid),
  public.correct_queued_eligibility_closure_v2(bigint,date,text,text,boolean,uuid,text),
  public.validate_birth_date_v1(date,text,boolean), public.age_band_v1(date,date), public.protective_age_v2(boolean,date)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_user_v2(text,text,text,text,text,date,text,text,boolean),
  public.review_account_birthday_v2(bigint,date,text,text,boolean,uuid),
  public.correct_queued_eligibility_closure_v2(bigint,date,text,text,boolean,uuid,text),
  public.validate_birth_date_v1(date,text,boolean), public.age_band_v1(date,date), public.protective_age_v2(boolean,date)
  TO service_role;

COMMIT;
