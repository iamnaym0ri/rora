-- Release 2.2.16: which upcoming Privacy Policy the served notice row points at, and which documents the database
-- carries. Read only; legal document records only (no user data).
BEGIN TRANSACTION READ ONLY;
SELECT terms_id, privacy_id, notice_path, notice_interval_days, published_at, notified_at, effective_date, updated_at FROM public.legal_upcoming_notice;
SELECT id, kind, version, sha256 FROM public.legal_documents WHERE kind = 'privacy' ORDER BY version;
SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='legal_documents' ORDER BY ordinal_position;
SELECT tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.legal_documents'::regclass,'public.legal_upcoming_notice'::regclass);
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.legal_documents'::regclass;
ROLLBACK;
