select now();
select 'row28', settings->'taste' taste, settings ? 'taste' has_taste, updated_at from verse_user_settings where user_id=28 and verse_type='aesthetics';
select 'trigger', tgenabled from pg_trigger where tgname='apply_verse_learning_reset';
select 'allowed28', account_learning_allowed(28,'aesthetics');
select 'feed28', count(*) from verse_feed_events e join verse_sub_accounts s on s.id=e.subaccount_id where s.user_id=28;
select 'hub28', count(*) from verse_hub_events where user_id=28;
select 'rows_with_reset', count(*) from verse_user_settings where settings #>> '{taste,resetAt}' is not null;
