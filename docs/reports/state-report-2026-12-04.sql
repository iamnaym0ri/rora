-- Rora state report 2026-12-04: production aggregates, READ-ONLY. Cutoff: end of 2026-12-03 UTC.
-- Run on the data VPS: psql -U postgres -d postgres, inside: set default_transaction_read_only=on; begin transaction read only; ... rollback;
-- Every query returns counts only: no user ids, emails, usernames, names, Verse names or message text.
-- Classes (shared CTE `cls`): team = official account (username 'rora') + accounts sharing a sign-in device or push installation
--   with it + the owner's account in the owner-agreed test-DM thread (2.2.19z); test = 28, 30, and usernames/names matching
--   e2e|test|fixture|harness|smoke|probe; bot = role other than 'user'; real = everyone else.
-- Periods: D 12-03, Dp 12-02, W0 11-27..12-03, Wp 11-20..11-26, M0 11-06..12-03, Mp 10-09..11-05 (end-exclusive dates in SQL).

set default_transaction_read_only = on;
begin transaction read only;
set local statement_timeout = '120s';

\echo '## 0a data starts (min/max of each source, all rows)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04')
select src, count(*) as rows, min(at)::date as first_day, max(at)::date as last_day from act where uid is not null group by src order by src;

\echo '## 0b account created_at reset marker'
select count(*) filter (where created_at::date = date '2026-03-25') as accounts_dated_2026_03_25,
  count(*) filter (where created_at::date = date '2026-03-25' and last_login_at < created_at) as with_login_before_created,
  min(created_at)::date as earliest_created, (select started_at from platform_account_ledger_baseline) as ledger_reliable_from,
  (select opening_total from platform_account_ledger_baseline) as ledger_opening_total from rora;

\echo '## 1a accounts by class (as of end of 2026-12-03) and after the cutoff'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r)
select cls, count(*) filter (where created_at < date '2026-12-04') as as_of_cutoff, count(*) filter (where created_at >= date '2026-12-04') as after_cutoff
from cls group by cls order by cls;

\echo '## 1b registrations per period by class (rora.created_at; accounts that still exist)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, count(c.uid) filter (where cls = 'real') as real, count(c.uid) filter (where cls = 'team') as team,
  count(c.uid) filter (where cls = 'test') as test, count(c.uid) filter (where cls = 'bot') as bot
from per left join cls c on c.created_at >= per.s and c.created_at < per.e group by p, s order by s desc, p;

\echo '## 1c platform ledger: registrations and deletions per period (all classes, incl. since-deleted accounts)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, coalesce(sum(l.registrations), 0) as registrations, coalesce(sum(l.deletions), 0) as deletions
from per left join platform_account_ledger_daily l on l.day >= per.s and l.day < per.e group by p, s order by s desc, p;

\echo '## 1d real accounts by sign-up method: all (as of cutoff), M0, Mp'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r)
select coalesce(created_via, 'unknown (pre-reset)') as method, count(*) as real_total,
  count(*) filter (where created_at >= date '2026-11-06' and created_at < date '2026-12-04') as m0,
  count(*) filter (where created_at >= date '2026-10-09' and created_at < date '2026-11-06') as mp
from cls where cls = 'real' and created_at < date '2026-12-04' group by 1 order by 2 desc;

\echo '## 1e linked OAuth providers by class (accounts may link more than one)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r)
select o.provider, count(distinct o.user_id) filter (where c.cls = 'real') as real, count(distinct o.user_id) filter (where c.cls <> 'real') as non_real
from oauth_identities o join cls c on c.uid = o.user_id group by 1 order by 1;

\echo '## 1f deletion and deactivation requests by status (purged accounts no longer have a class)'
select 'deletion' as kind, status, count(*), min(requested_at)::date as first, max(requested_at)::date as last from account_deletion_requests group by status
union all select 'deactivation', status, count(*), min(deactivated_at)::date, max(deactivated_at)::date from account_deactivation_requests group by status
union all select 'erasure_ledger', 'completed', count(*), min(completed_at)::date, max(completed_at)::date from account_erasure_ledger;

\echo '## 1g deletions per period (requests purged / pending)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, count(d.id) filter (where d.status = 'purged') as purged_requested_in_period, count(d.id) filter (where d.status not in ('purged', 'cancelled')) as pending
from per left join account_deletion_requests d on d.requested_at >= per.s and d.requested_at < per.e group by p, s order by s desc, p;

\echo '## 2a what was counted: action rows per source and class in M0 and Mp'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04')
select src, kind, count(*) filter (where cls = 'real' and at >= date '2026-11-06') as real_m0, count(*) filter (where cls <> 'real' and at >= date '2026-11-06') as nonreal_m0,
  count(*) filter (where cls = 'real' and at >= date '2026-10-09' and at < date '2026-11-06') as real_mp
from ract where at >= date '2026-10-09' group by src, kind order by kind, src;

\echo '## 2b unique real actives per period: any action / engaged (content or social) / new vs returning'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04')
select p, count(distinct a.uid) as active_any, count(distinct a.uid) filter (where a.kind in ('post','reply','edit','like','share','save','dm','channel_msg','prompt_response','join','follow','verse_create','call')) as active_engaged,
  count(distinct a.uid) filter (where a.reg >= per.s) as new_in_period, count(distinct a.uid) filter (where a.reg < per.s) as returning
from per left join ract a on a.cls = 'real' and a.day >= per.s and a.day < per.e group by p, s order by s desc, p;

\echo '## 2c unique actives per period for team and test (context)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04')
select p, count(distinct a.uid) filter (where a.cls = 'team') as team, count(distinct a.uid) filter (where a.cls = 'test') as test
from per left join ract a on a.day >= per.s and a.day < per.e group by p, s order by s desc, p;

\echo '## 2d real actives by known platform (push installation or store age signal; web is not recorded)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'),
plat as (select user_id, platform from push_installations where user_id is not null
         union select pa.user_id, pi.platform from push_installation_accounts pa join push_installations pi using (installation_id)
         union select user_id, platform from account_age_signals),
u as (select a.uid, per.p from per join ract a on a.cls = 'real' and a.day >= per.s and a.day < per.e group by a.uid, per.p)
select u.p, count(*) as actives,
  count(*) filter (where exists (select 1 from plat where plat.user_id = u.uid and plat.platform = 'ios')) as ios_app_seen,
  count(*) filter (where exists (select 1 from plat where plat.user_id = u.uid and plat.platform = 'android')) as android_app_seen,
  count(*) filter (where not exists (select 1 from plat where plat.user_id = u.uid)) as no_app_signal
from u group by u.p order by u.p;

\echo '## 2e multi-day share: real actives with >= 2 distinct active days'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'),
d as (select per.p, a.uid, count(distinct a.day) as days from per join ract a on a.cls = 'real' and a.day >= per.s and a.day < per.e group by per.p, a.uid)
select p, count(*) as actives, count(*) filter (where days >= 2) as multi_day from d where p in ('W0', 'Wp', 'M0', 'Mp') group by p order by p;

\echo '## 2f platform rollup cross-check (all classes; sessions + telemetry; platform_activity_daily)'
select day, active_accounts, returning_accounts, new_active_accounts, active_7d, active_30d, accounts_total, from_sessions, from_events
from platform_activity_daily where day in (date '2026-12-03', date '2026-12-02', date '2026-11-26', date '2026-11-05') order by day desc;

\echo '## 2g real activity by month, all time (context for the reset and for retention)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04')
select to_char(date_trunc('month', at), 'YYYY-MM') as month, count(*) filter (where cls = 'real') as real_rows, count(distinct uid) filter (where cls = 'real') as real_users,
  count(distinct uid) filter (where cls = 'real' and kind in ('post','reply','edit','like','share','save','dm','channel_msg','prompt_response','join','follow','verse_create','call')) as real_engaged_users, count(distinct uid) filter (where cls <> 'real') as nonreal_users
from ract group by 1 order by 1;

\echo '## 3a onboarding funnel: real registrations in M0 and Mp'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'),
dflt as (select mode() within group (order by bio) as bio, mode() within group (order by profile_picture) as pic from user_profiles),
prof as (select up.user_id, (
    (nullif(btrim(up.bio), '') is not null and up.bio is distinct from (select bio from dflt))
    or (nullif(up.profile_picture, '') is not null and up.profile_picture is distinct from (select pic from dflt) and up.profile_picture !~* '(default|placeholder)')
  ) as done from user_profiles up),
coh as (select c.uid, c.created_at, case when c.created_at >= date '2026-11-06' then 'M0' else 'Mp' end as cohort from cls c
  where c.cls = 'real' and c.created_at >= date '2026-10-09' and c.created_at < date '2026-12-04')
select cohort, count(*) as registered,
  count(*) filter (where (select done from prof where prof.user_id = coh.uid)) as profile_completed,
  count(*) filter (where exists (select 1 from ract a where a.uid = coh.uid and a.kind = 'join')) as joined_verse_non_automatic,
  count(*) filter (where exists (select 1 from ract a where a.uid = coh.uid and a.kind in ('post','reply','save','dm','channel_msg','call')
                                   and a.at >= coh.created_at and a.at < coh.created_at + interval '7 days')) as meaningful_action_7d,
  count(*) filter (where coh.created_at + interval '7 days' > timestamptz '2026-12-04 00:00+00') as seven_day_window_still_open
from coh group by cohort order by cohort;

\echo '## 3b automatic joins (exist?): memberships by kind'
select case when m.role = 'owner' then 'owner membership created with the Verse (automatic)'
            when v.is_predefined and m.joined_at - r.created_at < interval '2 minutes' then 'predefined Verse joined < 2 min after sign-up (automatic)'
            else 'member join (counted)' end as kind, count(*)
from verse_memberships m join verses v on v.id = m.verse_id join rora r on r.id = m.user_id group by 1 order by 1;

\echo '## 4a weekly sign-up cohorts (real, registered 2026-03-26..2026-12-03; weeks end on Thursdays like W0): D1, D7, week-4'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'),
days as (select distinct uid, day from ract where cls = 'real'),
coh as (select c.uid, c.created_at::date as c0,
          date '2026-11-27' + 7 * floor((c.created_at::date - date '2026-11-27') / 7.0)::int as wk
        from cls c where c.cls = 'real' and c.created_at >= date '2026-03-26' and c.created_at < date '2026-12-04')
select wk as cohort_week_start, count(*) as n,
  case when wk + 6 + 1 <= date '2026-12-03' then count(*) filter (where exists (select 1 from days d where d.uid = coh.uid and d.day = coh.c0 + 1))::text else 'pending' end as d1,
  case when wk + 6 + 7 <= date '2026-12-03' then count(*) filter (where exists (select 1 from days d where d.uid = coh.uid and d.day = coh.c0 + 7))::text else 'pending' end as d7,
  case when wk + 6 + 27 <= date '2026-12-03' then count(*) filter (where exists (select 1 from days d where d.uid = coh.uid and d.day between coh.c0 + 21 and coh.c0 + 27))::text else 'pending' end as week4
from coh group by wk order by wk;

\echo '## 5a Verses by status and owner class'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r)
select v.status, case when v.owner_user_id is null and v.is_predefined then 'system (predefined)' when v.owner_user_id is null then 'no owner (owner purged or never set)'
  else coalesce(c.cls, 'deleted owner') end as owner_class, count(*)
from verses v left join cls c on c.uid = v.owner_user_id group by 1, 2 order by 1, 2;

\echo '## 5b Verses by type and status'
select case coalesce(v.builder_config->>'recipe', '')
      when 'reader' then 'Reader' when 'showcase_wall' then 'Showcase' when 'channel_hub' then 'Channel Hub'
      when 'open_hours' then 'Open Hours' when 'collection_atlas' then 'Collection Atlas' when 'discovery_loop' then 'Discovery Loop'
      when 'hearth' then 'Hearth'
      else case when v.is_predefined then 'Predefined (' || v.template_key || ')' else 'Aesthetic club (no recipe)' end end as type, count(*) filter (where v.status = 'active') as live, count(*) filter (where v.status = 'archived') as archived,
  count(*) filter (where v.status = 'discarded') as deleted_discarded, count(*) as total from verses v group by 1 order by total desc;

\echo '## 5c Verses with >= 1 non-team (and >= 1 real) action in W0 and M0; Verses with >= 5 real members active in M0'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'), vact as (  -- actions attributable to one Verse (verse_id, uid, at, metric)
  select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id) as verse_id, p.user_id::bigint as uid,
         p.created_at at time zone 'UTC' as at,
         case when coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed' then 'seed_post' else 'post' end as metric
    from rora_posts p left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), c.user_id, c.created_at, 'reply'
    from rora_comments c join rora_posts p on p.id = c.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), l.user_id, l.created_at, 'like'
    from rora_post_likes l join rora_posts p on p.id = l.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), v.user_id, v.first_viewed_at, 'view'
    from rora_post_views v join rora_posts p on p.id = v.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select case when s.source_verse_key ~ '^verse:[0-9]+$' then substr(s.source_verse_key, 7)::bigint else pv.id end, s.user_id, s.saved_at, 'save'
    from saved_content s left join verses pv on pv.is_predefined and pv.slug = s.source_verse_key
  union all select coalesce(rm.verse_id, ch.verse_id), sb.user_id, m.created_at, 'channel_msg'
    from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
    left join verse_chat_rooms rm on rm.id = m.room_id left join verse_chat_channels ch on ch.id = m.channel_id
  union all select l.verse_id, l.user_id, l.created_at, 'like' from profile_verse_likes l
  union all select r.verse_id, sb.user_id, r.created_at, 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.verse_id, m.user_id, m.joined_at, 'join' from verse_memberships m join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')),
va as (select x.verse_id, x.uid, x.at, x.metric, c.cls from vact x left join cls c on c.uid = x.uid where x.verse_id is not null and x.metric <> 'seed_post' and x.at < date '2026-12-04'),
mem as (select m.verse_id, m.user_id from verse_memberships m join cls c on c.uid = m.user_id and c.cls = 'real' where m.status = 'active'),
m0act as (select distinct uid from ract where cls = 'real' and day >= date '2026-11-06')
select (select count(distinct verse_id) from va where cls <> 'team' and at >= date '2026-11-27') as nonteam_w0,
       (select count(distinct verse_id) from va where cls <> 'team' and at >= date '2026-11-06') as nonteam_m0,
       (select count(distinct verse_id) from va where cls = 'real' and at >= date '2026-11-27') as real_w0,
       (select count(distinct verse_id) from va where cls = 'real' and at >= date '2026-11-06') as real_m0,
       (select count(*) from (select verse_id from mem where user_id in (select uid from m0act) group by verse_id having count(*) >= 5) x) as verses_5plus_real_members_active_m0_anywhere,
       (select count(*) from (select verse_id from va where cls = 'real' and at >= date '2026-11-06' group by verse_id having count(distinct uid) >= 5) x) as verses_5plus_real_actors_in_verse_m0,
       (select max(n) from (select count(*) n from mem group by verse_id) x) as max_real_members_any_verse;

\echo '## 5d activity totals per period: all, team share (plus seeded posts)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'),
m as (
  select 'posts (user)' as metric, a.uid, a.at from act a where a.kind = 'post' and a.src = 'rora_posts'
  union all select 'posts (automated seed)', p.user_id, p.created_at at time zone 'UTC' from rora_posts p where coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed'
  union all select 'replies', uid, at from act where src = 'rora_comments'
  union all select 'saves', uid, at from act where src = 'saved_content'
  union all select 'likes/stars', uid, at from act where kind = 'like'
  union all select 'views (first post views)', uid, at from act where src = 'rora_post_views'
  union all select 'feed views (events)', sb.user_id, e.created_at from verse_feed_events e join sub sb on sb.sid = e.subaccount_id where e.event_type = 'view'
  union all select 'DMs', uid, at from act where kind = 'dm'
  union all select 'channel messages', uid, at from act where kind = 'channel_msg'
  union all select 'calls (sessions started)', cs.creator_user_id, cs.created_at from call_sessions cs
  union all select 'calls answered', cs.creator_user_id, cs.created_at from call_sessions cs where cs.answered_at is not null)
select per.p, m.metric, count(*) as total, count(*) filter (where c.cls = 'team') as team, count(*) filter (where c.cls = 'real') as real, count(*) filter (where c.cls = 'test') as test
from per join m on m.at >= per.s and m.at < per.e left join cls c on c.uid = m.uid
where per.p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by per.p, per.s, m.metric order by m.metric, per.s desc;

\echo '## 5e call participant-minutes per period (by join time; open legs capped at 2026-12-04)'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select per.p, count(cp.id) as legs, round(sum(extract(epoch from (least(coalesce(cp.left_at, timestamptz '2026-12-04 00:00+00'), timestamptz '2026-12-04 00:00+00') - cp.joined_at))) / 60.0, 1) as participant_minutes,
  round(sum(extract(epoch from (least(coalesce(cp.left_at, timestamptz '2026-12-04 00:00+00'), timestamptz '2026-12-04 00:00+00') - cp.joined_at))) filter (where c.cls = 'team') / 60.0, 1) as team_minutes,
  count(cp.id) filter (where cp.left_at is null) as open_legs
from per left join call_participants cp on cp.joined_at >= per.s and cp.joined_at < per.e left join cls c on c.uid = cp.user_id
where per.p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by per.p, per.s order by per.s desc;

\echo '## 5f top-5 Verses by M0 Verse-attributed actions (no seeded posts): share of all Verse-attributed actions per period'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'), vact as (  -- actions attributable to one Verse (verse_id, uid, at, metric)
  select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id) as verse_id, p.user_id::bigint as uid,
         p.created_at at time zone 'UTC' as at,
         case when coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed' then 'seed_post' else 'post' end as metric
    from rora_posts p left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), c.user_id, c.created_at, 'reply'
    from rora_comments c join rora_posts p on p.id = c.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), l.user_id, l.created_at, 'like'
    from rora_post_likes l join rora_posts p on p.id = l.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), v.user_id, v.first_viewed_at, 'view'
    from rora_post_views v join rora_posts p on p.id = v.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select case when s.source_verse_key ~ '^verse:[0-9]+$' then substr(s.source_verse_key, 7)::bigint else pv.id end, s.user_id, s.saved_at, 'save'
    from saved_content s left join verses pv on pv.is_predefined and pv.slug = s.source_verse_key
  union all select coalesce(rm.verse_id, ch.verse_id), sb.user_id, m.created_at, 'channel_msg'
    from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
    left join verse_chat_rooms rm on rm.id = m.room_id left join verse_chat_channels ch on ch.id = m.channel_id
  union all select l.verse_id, l.user_id, l.created_at, 'like' from profile_verse_likes l
  union all select r.verse_id, sb.user_id, r.created_at, 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.verse_id, m.user_id, m.joined_at, 'join' from verse_memberships m join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')),
va as (select x.verse_id, x.uid, x.at from vact x where x.verse_id is not null and x.metric <> 'seed_post' and x.at < date '2026-12-04'),
rank5 as (select verse_id, count(*) as n, row_number() over (order by count(*) desc, verse_id) as rk from va where at >= date '2026-11-06' group by verse_id order by n desc limit 5),
info as (select r.rk, case coalesce(v.builder_config->>'recipe', '')
      when 'reader' then 'Reader' when 'showcase_wall' then 'Showcase' when 'channel_hub' then 'Channel Hub'
      when 'open_hours' then 'Open Hours' when 'collection_atlas' then 'Collection Atlas' when 'discovery_loop' then 'Discovery Loop'
      when 'hearth' then 'Hearth'
      else case when v.is_predefined then 'Predefined (' || v.template_key || ')' else 'Aesthetic club (no recipe)' end end as type, v.status,
  (select count(*) from verse_memberships m join cls c on c.uid = m.user_id and c.cls = 'real' where m.verse_id = v.id and m.status = 'active') as real_members,
  case when v.owner_user_id is null and v.is_predefined then 'system' when v.owner_user_id is null then 'no owner' else (select cls from cls where uid = v.owner_user_id) end as owner_class
  from rank5 r join verses v on v.id = r.verse_id)
select 'V' || i.rk as label, i.type, i.status, i.owner_class, i.real_members,
  (select count(*) from va join per on per.p = 'M0' and va.at >= per.s and va.at < per.e where va.verse_id = r.verse_id) as m0_actions,
  round(100.0 * (select count(*) from va where va.verse_id = r.verse_id and va.at >= date '2026-11-06') / nullif((select count(*) from va where va.at >= date '2026-11-06'), 0), 1) as pct_m0,
  round(100.0 * (select count(*) from va where va.verse_id = r.verse_id and va.at >= date '2026-11-27') / nullif((select count(*) from va where va.at >= date '2026-11-27'), 0), 1) as pct_w0,
  round(100.0 * (select count(*) from va where va.verse_id = r.verse_id and va.at >= date '2026-10-09' and va.at < date '2026-11-06') / nullif((select count(*) from va where va.at >= date '2026-10-09' and va.at < date '2026-11-06'), 0), 1) as pct_mp
from rank5 r join info i on i.rk = r.rk order by r.rk;

\echo '## 5g Verse-attributed action totals per period and top-5 combined share'
with official as (select id from rora where lower(username) = 'rora'),
links as (  -- sign-in devices and push installations an account has used
  select user_id, 'd:' || device_id::text as k from account_device_links
  union select user_id, 'i:' || installation_id::text from push_installation_accounts
  union select user_id, 'i:' || installation_id::text from push_installations where user_id is not null),
shared_with_official as (select distinct a.user_id from links a join links b on a.k = b.k and a.user_id <> b.user_id
  where b.user_id in (select id from official)),
cls as (
  select r.id as uid, r.created_at, r.created_via,
    case
      when lower(r.username) = 'rora' then 'team'                                        -- official Rora account (usernamePolicy OFFICIAL_USERNAME)
      when r.id in (28, 30) then 'test'                                                    -- test 28 + reviewer demo 30
      when r.id in (select user_id from shared_with_official) then 'team'                  -- founder: same device/push install as the official account
      when r.id in (select user_id from main_message_participants
                    where thread_id = 214 and user_id <> 28) then 'team'                   -- founder: owner's account in the owner-agreed test-DM thread (2.2.19z)
      when r.username ~* '(e2e|test|fixture|harness|smoke|probe)'
        or coalesce(r.name, '') ~* '(e2e|test|fixture|harness|smoke|probe)' then 'test'  -- e2e / fixture / harness accounts
      when coalesce(r.role, 'user') <> 'user' then 'bot'                                   -- bot/system role
      else 'real' end as cls
  from rora r), per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')), sub as (select id as sid, user_id, verse_id from verse_sub_accounts),
act as (  -- user-initiated actions recorded server-side (uid, at, src, kind)
  select p.user_id::bigint as uid, p.created_at at time zone 'UTC' as at, 'rora_posts' as src, 'post' as kind from rora_posts p
    where not (coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed')   -- automated seed promotions excluded
  union all select c.user_id, c.created_at, 'rora_comments', 'reply' from rora_comments c
  union all select c.user_id, c.edited_at, 'rora_comments.edited_at', 'edit' from rora_comments c where c.edited_at is not null
  union all select l.user_id, l.created_at, 'rora_post_likes', 'like' from rora_post_likes l
  union all select l.user_id, l.created_at, 'profile_verse_likes', 'like' from profile_verse_likes l
  union all select l.user_id, l.created_at, 'verse_likes', 'like' from verse_likes l
  union all select s.user_id, s.created_at, 'rora_post_shares', 'share' from rora_post_shares s
  union all select v.user_id, v.first_viewed_at, 'rora_post_views', 'view' from rora_post_views v
  union all select s.user_id, s.saved_at, 'saved_content', 'save' from saved_content s
  union all select sb.user_id, m.created_at, 'dm_messages', 'dm' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'dm_messages.edited_at', 'edit' from dm_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select m.sender_id, m.created_at, 'main_messages', 'dm' from main_messages m
  union all select m.sender_id, m.edited_at, 'main_messages.edited_at', 'edit' from main_messages m where m.edited_at is not null
  union all select sb.user_id, m.created_at, 'verse_chat_messages', 'channel_msg' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
  union all select sb.user_id, m.edited_at, 'verse_chat_messages.edited_at', 'edit' from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id where m.edited_at is not null
  union all select sb.user_id, r.created_at, 'verse_prompt_responses', 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.user_id, m.joined_at, 'verse_memberships (non-automatic)', 'join' from verse_memberships m
    join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')
  union all select j.requester_user_id, j.created_at, 'verse_join_requests', 'join' from verse_join_requests j
  union all select f.user_id, f.created_at at time zone 'UTC', 'friends', 'follow' from friends f
  union all select v.owner_user_id, v.created_at, 'verses (created)', 'verse_create' from verses v where v.owner_user_id is not null
  union all select cp.user_id, cp.joined_at, 'call_participants', 'call' from call_participants cp
  union all select cs.creator_user_id, cs.created_at, 'call_sessions (started)', 'call' from call_sessions cs
  union all select d.user_id, d.linked_at, 'account_device_links (sign-in on a device)', 'login' from account_device_links d
  union all select r.id, r.last_login_at, 'rora.last_login_at (last only)', 'login' from rora r where r.last_login_at is not null
  union all select x.reporter_user_id, x.created_at, 'content_reports', 'report' from content_reports x
  union all select x.reporter_user_id, x.created_at, 'verse_moderation_reports', 'report' from verse_moderation_reports x
  union all select x.reporter_user_id, x.created_at, 'feedback_submissions', 'support' from feedback_submissions x
  union all select x.reporter_user_id, x.created_at, 'bug_reports', 'support' from bug_reports x
  union all select e.user_id, e.created_at, 'user_verse_activity_events (enter/visit/action)', 'open' from user_verse_activity_events e
    where e.event_type in ('enter_verse', 'visit', 'action')
  union all select e.user_id, e.created_at, 'verse_hub_events (enter/like/unlike/create/click/dismiss/join/leave)', 'open' from verse_hub_events e
    where e.event_type in ('enter', 'like', 'unlike', 'create', 'click', 'dismiss', 'join', 'leave')
  union all select sb.user_id, e.created_at, 'verse_feed_events (view/open/pick/like/search/save/hide/comment)', 'feed' from verse_feed_events e
    join sub sb on sb.sid = e.subaccount_id
    where e.event_type in ('view', 'open', 'explore_pick', 'like', 'search_submit', 'save', 'hide', 'comment')),
ract as (select a.uid, a.at, a.src, a.kind, (a.at at time zone 'UTC')::date as day, c.cls, c.created_at as reg
  from act a join cls c on c.uid = a.uid where a.at < date '2026-12-04'), vact as (  -- actions attributable to one Verse (verse_id, uid, at, metric)
  select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id) as verse_id, p.user_id::bigint as uid,
         p.created_at at time zone 'UTC' as at,
         case when coalesce(p.metadata, '{}') ? 'seedAsset' or coalesce(p.metadata, '{}') ? 'seed' then 'seed_post' else 'post' end as metric
    from rora_posts p left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), c.user_id, c.created_at, 'reply'
    from rora_comments c join rora_posts p on p.id = c.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), l.user_id, l.created_at, 'like'
    from rora_post_likes l join rora_posts p on p.id = l.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select coalesce(case when p.verse_id ~ '^[0-9]+$' then p.verse_id::bigint end, pv.id), v.user_id, v.first_viewed_at, 'view'
    from rora_post_views v join rora_posts p on p.id = v.post_id left join verses pv on pv.is_predefined and pv.slug = p.verse_id
  union all select case when s.source_verse_key ~ '^verse:[0-9]+$' then substr(s.source_verse_key, 7)::bigint else pv.id end, s.user_id, s.saved_at, 'save'
    from saved_content s left join verses pv on pv.is_predefined and pv.slug = s.source_verse_key
  union all select coalesce(rm.verse_id, ch.verse_id), sb.user_id, m.created_at, 'channel_msg'
    from verse_chat_messages m join sub sb on sb.sid = m.sender_subaccount_id
    left join verse_chat_rooms rm on rm.id = m.room_id left join verse_chat_channels ch on ch.id = m.channel_id
  union all select l.verse_id, l.user_id, l.created_at, 'like' from profile_verse_likes l
  union all select r.verse_id, sb.user_id, r.created_at, 'prompt_response' from verse_prompt_responses r join sub sb on sb.sid = r.subaccount_id
  union all select m.verse_id, m.user_id, m.joined_at, 'join' from verse_memberships m join verses v on v.id = m.verse_id join rora r on r.id = m.user_id
    where m.role <> 'owner' and not (v.is_predefined and m.joined_at - r.created_at < interval '2 minutes')),
va as (select x.verse_id, x.at from vact x where x.verse_id is not null and x.metric <> 'seed_post' and x.at < date '2026-12-04'),
top5 as (select verse_id from va where at >= date '2026-11-06' group by verse_id order by count(*) desc, verse_id limit 5)
select per.p, count(va.*) as verse_actions, count(va.*) filter (where va.verse_id in (select verse_id from top5)) as top5_actions,
  round(100.0 * count(va.*) filter (where va.verse_id in (select verse_id from top5)) / nullif(count(va.*), 0), 1) as top5_pct
from per left join va on va.at >= per.s and va.at < per.e where per.p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by per.p, per.s order by per.s desc;

\echo '## 6a waitlist sign-ups per period (and all time)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, count(w.id) as waitlist_signups from per left join waitlist_signups w on w.created_at >= per.s and w.created_at < per.e group by p, s
union all select 'all time (' || coalesce(min(created_at)::date::text, '-') || '..' || coalesce(max(created_at)::date::text, '-') || ')', count(*) from waitlist_signups order by 1;

\echo '## 6b Verse invites and referrals'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, count(i.id) as invites_created from per left join verse_invites i on i.created_at >= per.s and i.created_at < per.e group by p, s
union all select 'all-time uses (cumulative use_count; no per-use timestamp)', coalesce(sum(use_count), 0) from verse_invites
union all select 'referral codes (all time)', count(*) from verse_referrals
union all select 'referral conversions (all time)', count(*) from verse_referral_conversions order by 1;

\echo '## 6c attribution columns present in the schema (utm/referrer/campaign/source)'
select table_name, column_name from information_schema.columns
where table_schema = 'public' and (column_name ~* '(utm|referr|campaign|attribution|install_source|landing)' or (table_name = 'waitlist_signups' and column_name = 'source'))
order by 1, 2;

\echo '## 7a push deliveries per period by state'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, d.state, coalesce(d.terminal_reason, '-') as reason, count(d.id) from per join push_deliveries d on d.created_at >= per.s and d.created_at < per.e
where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s, d.state, 3 order by s desc, p, 4 desc;

\echo '## 7b user reports per period by category (content_reports + verse_moderation_reports)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, 'content_reports' as src, r.reason_code as category, count(r.id) from per join content_reports r on r.created_at >= per.s and r.created_at < per.e group by p, s, 3
union all select p, 'verse_moderation_reports', r.reason, count(r.id) from per join verse_moderation_reports r on r.created_at >= per.s and r.created_at < per.e group by p, s, 3
union all select 'all time', 'content_reports', reason_code, count(*) from content_reports group by 3
union all select 'all time', 'verse_moderation_reports', reason, count(*) from verse_moderation_reports group by 3 order by 1, 2, 3;

\echo '## 7c moderation decisions per period (moderation_events)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, m.event_type, m.actor_type, count(m.id) from per join moderation_events m on m.created_at >= per.s and m.created_at < per.e
where p in ('W0', 'Wp', 'M0', 'Mp') group by p, s, 2, 3 order by s desc, p, 4 desc;

\echo '## 7d Verse Logs post problems (verse.post.refused / removed / failed) per period'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, coalesce(e.action_type, '-') as action, count(e.id) from per left join verse_owner_audit_events e on e.created_at >= per.s and e.created_at < per.e
  and e.action_type in ('verse.post.refused', 'verse.post.removed', 'verse.post.failed') where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s, 2 order by s desc;

\echo '## 7e support submissions by category (feedback + bug reports), per period and all time'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, 'feedback' as src, f.category, count(f.id) from per join feedback_submissions f on f.created_at >= per.s and f.created_at < per.e group by p, 3
union all select p, 'bug', b.category, count(b.id) from per join bug_reports b on b.created_at >= per.s and b.created_at < per.e group by p, 3
union all select 'all time', 'feedback', category, count(*) from feedback_submissions group by 3
union all select 'all time', 'bug', category, count(*) from bug_reports group by 3 order by 1, 2;

\echo '## 7f client error table and platform incidents per period'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, 'platform_client_errors (fingerprints seen)' as src, count(x.fingerprint)::text as n from per left join platform_client_errors x on x.last_seen_at >= per.s and x.first_seen_at < per.e group by p, s
union all select p, 'platform_incidents declared (' || coalesce(i.severity, '-') || ')', count(i.id)::text from per join platform_incidents i on i.declared_at >= per.s and i.declared_at < per.e group by p, i.severity
order by 1, 2;

\echo '## 8a AI (intelligence) runs per period by workload and outcome; Verse assembly workloads (recipe/structure/framing/overrides/name)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, r.workload, coalesce(r.outcome, '-') as outcome, count(r.run_id) from per join intelligence_runs r on r.opened_at >= per.s and r.opened_at < per.e
where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s, 2, 3
union all select 'all time', workload, 'runs', count(*) from intelligence_runs group by 2 order by 1, 2;

\echo '## 8b AI calls per period: attempts, retries, tokens, priced USD (latest valuation per call)'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06')),
val as (select distinct on (call_id) call_id, currency, pricing_status, amount from intelligence_call_valuations order by call_id, valuation_seq desc)
select p, count(c.call_id) as calls, count(c.call_id) filter (where c.attempt_index > 1 or c.retry_of_call_id is not null) as retries,
  coalesce(sum(c.usage_input_tokens), 0) as input_tokens, coalesce(sum(c.usage_output_tokens), 0) as output_tokens,
  round(coalesce(sum(v.amount) filter (where v.currency = 'USD' and v.pricing_status = 'priced'), 0), 4) as usd_priced,
  count(c.call_id) filter (where v.pricing_status in ('unpriced_pending', 'indeterminate')) as unpriced_calls
from per left join intelligence_calls c on c.started_at >= per.s and c.started_at < per.e left join val v on v.call_id = c.call_id
where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s order by s desc;

\echo '## 8c attempt_index distribution (retry definition check)'
select attempt_index, count(*), count(*) filter (where retry_of_call_id is not null) as with_retry_of from intelligence_calls group by 1 order by 1;

\echo '## 8d media safety checks per period: SafeSearch (google.vision image), Video Intelligence, PhotoDNA + Arachnid Shield clearances'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, m.provider || ' ' || m.capability as check_kind, count(*) from per join media_screening_results m on m.submitted_at >= per.s and m.submitted_at < per.e
where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s, 2
union all select p, 'known-content clearance (' || k.matchers || ')', count(*) from per join known_content_clearances k on k.cleared_at >= per.s and k.cleared_at < per.e
where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s, 2 order by 1, 2;

\echo '## 8e media stored (Supabase storage on the data VPS): GB now and GB added per period, by bucket'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select 'now' as p, bucket_id, count(*) as objects, round(sum(coalesce((metadata->>'size')::bigint, 0)) / 1e9, 4) as gb from storage.objects group by bucket_id
union all select per.p, o.bucket_id, count(*), round(sum(coalesce((o.metadata->>'size')::bigint, 0)) / 1e9, 4) from per join storage.objects o on o.created_at >= per.s and o.created_at < per.e
where per.p in ('W0', 'Wp', 'M0', 'Mp') group by per.p, o.bucket_id order by 1, 2;

\echo '## 8f push sends per period (deliveries accepted by APNs/FCM) and failures'
with per(p, s, e) as (values
  ('D',  date '2026-12-03', date '2026-12-04'), ('Dp', date '2026-12-02', date '2026-12-03'),
  ('W0', date '2026-11-27', date '2026-12-04'), ('Wp', date '2026-11-20', date '2026-11-27'),
  ('M0', date '2026-11-06', date '2026-12-04'), ('Mp', date '2026-10-09', date '2026-11-06'))
select p, count(d.id) as deliveries, count(d.id) filter (where d.state = 'accepted') as accepted, count(d.id) filter (where d.state = 'failed') as failed,
  count(d.id) filter (where d.state = 'suppressed') as suppressed
from per left join push_deliveries d on d.created_at >= per.s and d.created_at < per.e where p in ('D', 'W0', 'Wp', 'M0', 'Mp') group by p, s order by s desc;

\echo '## 9 revenue tables (payment / purchase / subscription / invoice / stripe / entitlement / billing / iap)'
select table_schema, table_name from information_schema.tables
where table_schema not in ('pg_catalog', 'information_schema') and table_name ~* '(payment|purchase|subscri|invoice|stripe|entitle|billing|^iap|_iap|revenue|order|checkout|price)'
order by 1, 2;

rollback;

-- ===========================================================================================================
-- Appendix A: class-rule derivation (run during exploration). Output = opaque labels A01..A45 in creation order
-- with booleans and counts; no ids, usernames or names. Used to check the team/test rules above.
-- ===========================================================================================================
set default_transaction_read_only = on;
begin transaction read only;
\echo '## A1 per-account signals under opaque labels'
with official as (select id from rora where lower(username)='rora'),
devs as (select user_id, device_id from account_device_links),
inst as (select user_id, installation_id from push_installation_accounts union select user_id, installation_id from push_installations where user_id is not null),
f as (
 select r.id, r.created_at, r.created_via, (r.id in (select id from official)) as is_official, r.id in (28,30) as is_28_30,
  (r.username ~* '(e2e|test|fixture|harness|smoke|probe|qa|demo|review)' or r.name ~* '(e2e|test|fixture|harness|smoke|probe|qa|demo|review)') as test_pattern,
  exists (select 1 from devs a join devs b on a.device_id=b.device_id where a.user_id=r.id and b.user_id in (select id from official) and a.user_id<>b.user_id) as dev_w_official,
  exists (select 1 from inst a join inst b on a.installation_id=b.installation_id where a.user_id=r.id and b.user_id in (select id from official) and a.user_id<>b.user_id) as inst_w_official,
  exists (select 1 from devs a join devs b on a.device_id=b.device_id where a.user_id=r.id and b.user_id in (28,30) and a.user_id<>b.user_id) as dev_w_2830,
  exists (select 1 from inst a join inst b on a.installation_id=b.installation_id where a.user_id=r.id and b.user_id in (28,30) and a.user_id<>b.user_id) as inst_w_2830,
  (select count(*) from verses v where v.owner_user_id=r.id) as verses_owned,
  (select count(*) from rora_posts p where p.user_id=r.id) as posts,
  r.last_login_at::date as last_login, r.is_backer,
  (select count(*) from account_deletion_requests d where d.user_id=r.id) as del_req,
  (select count(*) from verse_sub_accounts s where s.user_id=r.id) as subaccts
 from rora r)
select 'A'||lpad(row_number() over (order by created_at, id)::text,2,'0') as label, created_at::date as created, coalesce(created_via,'-') as via,
 is_official as off, is_28_30 as t2830, test_pattern as tpat, dev_w_official as dev_off, inst_w_official as inst_off, dev_w_2830 as dev_t, inst_w_2830 as inst_t,
 verses_owned as v_own, posts, subaccts as subs, last_login, is_backer as backer, del_req
from f order by created_at, id;

\echo '## A2 team links for candidate labels'
with lab as (select id, 'A'||lpad(row_number() over (order by created_at, id)::text,2,'0') as label from rora),
team0 as (select id from rora where lower(username)='rora' union select id from lab where label='A41'),
devs as (select user_id, device_id from account_device_links),
inst as (select user_id, installation_id from push_installation_accounts union select user_id, installation_id from push_installations where user_id is not null),
sub as (select id sid, user_id from verse_sub_accounts),
dmpair as (select distinct s1.user_id u1, s2.user_id u2 from dm_members a join dm_members b on a.thread_id=b.thread_id and a.subaccount_id<>b.subaccount_id join sub s1 on s1.sid=a.subaccount_id join sub s2 on s2.sid=b.subaccount_id),
mmpair as (select distinct a.user_id u1, b.user_id u2 from main_message_participants a join main_message_participants b on a.thread_id=b.thread_id and a.user_id<>b.user_id)
select l.label,
 exists(select 1 from devs a join devs b using (device_id) where a.user_id=l.id and b.user_id in (select id from team0) and a.user_id<>b.user_id) dev_team,
 exists(select 1 from inst a join inst b using (installation_id) where a.user_id=l.id and b.user_id in (select id from team0) and a.user_id<>b.user_id) inst_team,
 (select count(*) from dmpair where u1=l.id and u2 in (28,30)) dm_w_2830, (select count(*) from mmpair where u1=l.id and u2 in (28,30)) mm_w_2830,
 (select count(*) from dmpair where u1=l.id and u2 in (select id from team0)) dm_w_team, (select count(*) from mmpair where u1=l.id and u2 in (select id from team0)) mm_w_team,
 (select string_agg(distinct platform||'/'||coalesce(environment,'-'), ',') from push_installations p where p.user_id=l.id) push_platforms,
 (select count(*) from verse_memberships m where m.user_id=l.id) memberships
from lab l where l.label in ('A01','A02','A08','A17','A34','A40','A41','A42','A43','A44','A45') order by 1;

\echo '## A3 which label is the other participant of the owner-agreed test-DM thread (2.2.19z)'
with lab as (select id, 'A'||lpad(row_number() over (order by created_at, id)::text,2,'0') as label from rora)
select 'thread214_other_participants', string_agg(l.label, ',' order by l.label), count(*)
from main_message_participants p join lab l on l.id=p.user_id where p.thread_id=214 and p.user_id<>28;
rollback;

-- ===========================================================================================================
-- Appendix B: non-SQL sources (described, not SQL)
-- * Railway API logs, retained ~7 days (earliest line 2026-11-27 01:39 UTC): `railway logs -p <project> -e <env> -s <api service>
--   <deploymentId> --since <iso> --until <iso> --json -n 5000 [--http]` in 2-hour windows over the 3 API deployments live in W0
--   (ae7ea8a8, ceeadf55, 76f1c831). Aggregated in memory to counts: requests per day and status class; 5xx by method + path shape;
--   user agents reduced to a class (uptime monitor / crawler / script / iOS app WebView / Android app WebView / mobile / desktop / other);
--   short-link paths (/s/..., /join/...); app-log level counts; error and warn signatures with digits, UUIDs and emails replaced.
--   No IP, user agent string, request id, user id or body is kept or printed.
-- * Vercel: GET /v2/teams/<team> (plan), /v1|v2 usage (not readable with the CLI token), /v6/deployments for the rora project since Nov 6.
-- * Repository (origin/main bc23877b6): package.json dependency scan, Android/iOS StoreKit/BillingClient scan, server payment/receipt scan.
