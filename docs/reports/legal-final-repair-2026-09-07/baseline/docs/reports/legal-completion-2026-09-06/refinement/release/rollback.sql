-- Restore selection only; retain immutable documents and acceptance events.
BEGIN;
LOCK TABLE public.legal_current_documents IN EXCLUSIVE MODE;
DO $release$ BEGIN IF NOT EXISTS(SELECT 1 FROM public.legal_current_documents WHERE singleton AND (terms_id,privacy_id)=('terms:2026-09-07.r1:79e51545002ee966','privacy:2026-09-07.r1:53a7fb0593085945')) THEN RAISE EXCEPTION 'unexpected_legal_selection'; END IF; END $release$;
UPDATE public.legal_current_documents SET (terms_id,privacy_id)=('terms:2026-03-12:0fd2e027afe65b6a','privacy:2026-09-05:067c5d437baa43d7') WHERE singleton;
COMMIT;
