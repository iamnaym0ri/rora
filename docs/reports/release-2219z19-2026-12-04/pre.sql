select now();
select 'feed_events', count(*) total,
 count(*) filter (where s.id is null or r.id is null) orphans,
 count(*) filter (where s.user_id=28) acct28,
 count(*) filter (where s.user_id is distinct from 28) others
from verse_feed_events e left join verse_sub_accounts s on s.id=e.subaccount_id left join rora r on r.id=s.user_id;
select 'acct28', (select count(*) from verse_hub_events where user_id=28) hub, (select count(*) from verse_user_taste_profiles where user_id=28) taste, (select count(*) from verse_user_tag_weights where user_id=28) tags, (select count(*) from verse_user_verse_stats where user_id=28) stats, (select settings #>> '{taste,resetAt}' from verse_user_settings where user_id=28 and verse_type='aesthetics') reset_at, (select settings #>> '{taste,tracking}' from verse_user_settings where user_id=28 and verse_type='aesthetics') tracking;
select 'others_hub', count(*) from verse_hub_events where user_id<>28;
