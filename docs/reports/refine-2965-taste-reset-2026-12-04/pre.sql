select tableowner from pg_tables where schemaname='public' and tablename='verse_user_settings';
select 'row28', id, settings->'taste' taste, settings ? 'taste' has_taste, updated_at from verse_user_settings where user_id=28 and verse_type='aesthetics';
select 'subs28_taste_false', count(*) from verse_sub_accounts where user_id=28 and acc_settings #>> '{verse_settings,taste,tracking}'='false';
select 'main28', settings #>> '{verseSystem,data,allowPersonalization}' p, settings #>> '{verseSystem,data,allowTasteLearning}' t from rora_main_settings where user_id=28;
select 'allowed28', account_learning_allowed(28,'aesthetics');
select 'cleanup_state28', count(*) from learning_cleanup_state where user_id=28;
select 'other_taste_keys', count(*) from verse_user_settings where settings ? 'taste' and user_id<>28;
