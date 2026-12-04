select now();
select 'row28', settings->'taste' taste, updated_at from verse_user_settings where user_id=28 and verse_type='aesthetics';
\echo ==account_learning_allowed
select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='account_learning_allowed';
\echo ==guard triggers using guard_learning_write
select tgrelid::regclass, tgname, pg_get_triggerdef(t.oid) from pg_trigger t join pg_proc p on p.oid=t.tgfoid where p.proname='guard_learning_write' order by 1;
\echo ==resets in the wild (counts only)
select verse_type, count(*) filter (where settings #>> '{taste,resetAt}' is not null) reset_rows, count(*) filter (where settings #>> '{taste,tracking}'='false') tracking_false from verse_user_settings group by 1 order by 1;
\echo ==roles
select current_user, rolsuper from pg_roles where rolname=current_user;
select has_parameter_privilege('session_replication_role','SET');
