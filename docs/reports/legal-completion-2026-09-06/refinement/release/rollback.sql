-- Restore selection only; retain immutable documents and acceptance events.
BEGIN;
LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;
DO $release$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_current_documents WHERE singleton AND (terms_id,privacy_id)=('terms:2026-09-08.r5:d8976c930f732319','privacy:2026-09-09.r6:6c07fc4c65bec7d8')) THEN RAISE EXCEPTION 'unexpected_legal_selection'; END IF; END $release$;
UPDATE public.legal_current_documents SET (terms_id,privacy_id)=('terms:2026-03-12:0fd2e027afe65b6a','privacy:2026-09-05:067c5d437baa43d7') WHERE singleton;
COMMIT;
