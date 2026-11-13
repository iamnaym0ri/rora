\pset footer off
BEGIN READ ONLY;
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.verse_activity_events'::regclass ORDER BY 1;
SELECT tgname, pg_get_triggerdef(t.oid) FROM pg_trigger t WHERE tgrelid='public.verse_activity_events'::regclass AND NOT tgisinternal;
SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='verse_activity_events' ORDER BY ordinal_position;
SELECT activity_type, object_type, count(*), count(*) FILTER (WHERE actor_sub_acc_id IS NULL) null_actor FROM verse_activity_events GROUP BY 1,2 ORDER BY 3 DESC;
SELECT pg_get_functiondef('public.upsert_activity_event_rollup'::regproc) ;
ROLLBACK;
