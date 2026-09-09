BEGIN;
CREATE TABLE IF NOT EXISTS public.legal_documents (
 id text PRIMARY KEY,kind text NOT NULL CHECK(kind IN ('terms','privacy')),version text NOT NULL,
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),content_text text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(kind,version,sha256)
);
CREATE TABLE IF NOT EXISTS public.legal_current_documents (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 terms_id text NOT NULL REFERENCES public.legal_documents(id),privacy_id text NOT NULL REFERENCES public.legal_documents(id),
 legacy_cutoff timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS public.legal_acceptance_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
 idempotency_key uuid NOT NULL,terms_id text NOT NULL REFERENCES public.legal_documents(id),privacy_id text NOT NULL REFERENCES public.legal_documents(id),
 action text NOT NULL CHECK(action IN ('signup_password','signup_oauth','existing_user')),
 accepted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(user_id,idempotency_key)
);
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_current_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_acceptance_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_documents,public.legal_current_documents,public.legal_acceptance_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.legal_documents TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.legal_current_documents TO service_role;
GRANT SELECT,INSERT,DELETE ON public.legal_acceptance_events TO service_role;
CREATE OR REPLACE FUNCTION public.reject_legal_document_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable_legal_record'; END;
$$;
DROP TRIGGER IF EXISTS immutable_legal_document ON public.legal_documents;
CREATE TRIGGER immutable_legal_document BEFORE UPDATE OR DELETE ON public.legal_documents FOR EACH ROW EXECUTE FUNCTION public.reject_legal_document_mutation();
DROP TRIGGER IF EXISTS immutable_legal_event ON public.legal_acceptance_events;
CREATE TRIGGER immutable_legal_event BEFORE UPDATE ON public.legal_acceptance_events FOR EACH ROW EXECUTE FUNCTION public.reject_legal_document_mutation();
CREATE OR REPLACE FUNCTION public.accept_legal_documents_v2(p_user_id bigint,p_key uuid,p_terms_id text,p_terms_hash text,p_privacy_id text,p_privacy_hash text,p_action text,p_agree_terms boolean,p_ack_privacy boolean)
RETURNS SETOF public.legal_acceptance_events LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c legal_current_documents; e legal_acceptance_events;
BEGIN
 IF p_agree_terms IS DISTINCT FROM true OR p_ack_privacy IS DISTINCT FROM true THEN RAISE EXCEPTION 'legal_not_accepted'; END IF;
 PERFORM 1 FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'account_missing'; END IF;
 SELECT * INTO e FROM legal_acceptance_events WHERE user_id=p_user_id AND idempotency_key=p_key;
 IF FOUND THEN
  IF e.terms_id<>p_terms_id OR e.privacy_id<>p_privacy_id OR e.action<>p_action THEN RAISE EXCEPTION 'legal_replay_conflict'; END IF;
  IF NOT EXISTS(SELECT 1 FROM legal_documents WHERE id=e.terms_id AND sha256=p_terms_hash)
   OR NOT EXISTS(SELECT 1 FROM legal_documents WHERE id=e.privacy_id AND sha256=p_privacy_hash) THEN RAISE EXCEPTION 'legal_replay_conflict'; END IF;
  RETURN NEXT e; RETURN;
 END IF;
 SELECT * INTO c FROM legal_current_documents WHERE singleton FOR SHARE;
 IF NOT FOUND OR c.terms_id<>p_terms_id OR c.privacy_id<>p_privacy_id
  OR NOT EXISTS(SELECT 1 FROM legal_documents WHERE id=p_terms_id AND kind='terms' AND sha256=p_terms_hash)
  OR NOT EXISTS(SELECT 1 FROM legal_documents WHERE id=p_privacy_id AND kind='privacy' AND sha256=p_privacy_hash)
 THEN RAISE EXCEPTION 'legal_version_stale'; END IF;
 INSERT INTO legal_acceptance_events(user_id,idempotency_key,terms_id,privacy_id,action)
 VALUES(p_user_id,p_key,p_terms_id,p_privacy_id,p_action) RETURNING * INTO e;
 RETURN NEXT e;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_legal_documents_v2(bigint,uuid,text,text,text,text,text,boolean,boolean),public.reject_legal_document_mutation() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accept_legal_documents_v2(bigint,uuid,text,text,text,text,text,boolean,boolean) TO service_role;
COMMIT;
