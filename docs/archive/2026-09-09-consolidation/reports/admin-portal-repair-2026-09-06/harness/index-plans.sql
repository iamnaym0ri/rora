-- R5 — INDEX PLAN VERIFICATION, against an ISOLATED disposable database.
--
-- The recon asserted that "an index on lower(username) accelerates the username
-- lookup". The brief is right to refuse that as a guarantee: an index on
-- `lower(username)` does NOT serve `username ILIKE '%q%'` — the expression does
-- not match, the operator is not one a b-tree can use for a leading wildcard,
-- and the default collation gives `text_ops`, not the `text_pattern_ops` a
-- prefix search would need.
--
-- So this measures instead of asserting. Synthetic rows only; no production
-- data, no production connection, and the container is destroyed afterwards.

\timing off
set client_min_messages = warning;
-- The Supabase image locks down `public`; everything here lives in its own
-- schema, which also keeps the measurement obviously separate from anything else.
set search_path = r5, public;

-- ── Schema, only the columns the repaired queries touch ────────────────────
create table rora (
  id           bigserial primary key,
  username     text not null,
  email        text not null,
  created_at   timestamptz not null default now()
);

create table moderation_subject_state (
  id                  bigserial primary key,
  subject_type        text not null,
  subject_id          text not null,
  origin_architecture text,
  verse_type          text,
  owner_user_id       bigint,
  visibility_state    text not null,
  decision_state      text not null,
  assigned_to         uuid,
  reason_codes        text[] not null default '{}',
  confidence_scores   jsonb  not null default '{}'::jsonb,
  updated_at          timestamptz not null default now()
);

create table privilege_audit_log (
  id                bigserial primary key,
  actor_account_id  uuid,
  actor_tier        text,
  action_type       text not null,
  target_type       text,
  target_id         text,
  correlation_id    text,
  created_at        timestamptz not null default now()
);

-- ── Meaningful synthetic volume ────────────────────────────────────────────
-- 200k accounts, 300k queue rows, 500k audit events. Enough that the planner
-- has a real choice to make: on a thousand rows it will seq-scan whatever you
-- give it, and a seq scan on a tiny fixture is not itself a defect.
insert into rora (username, email)
select 'user_' || g || '_' || md5(g::text),
       'u' || g || '@example.invalid'
from generate_series(1, 200000) g;

-- A handful of all-numeric handles, the case the old search could not reach.
insert into rora (username, email)
select g::text, 'n' || g || '@example.invalid' from generate_series(1000, 1200) g;

insert into moderation_subject_state
  (subject_type, subject_id, origin_architecture, decision_state, visibility_state, reason_codes, confidence_scores, updated_at)
select
  (array['post','comment','seed_asset','main_dm_message','verse_chat_message','user_profile'])[1 + (g % 6)],
  md5(g::text),
  case when g % 3 = 0 then 'verse' else 'main' end,
  case when g % 5 = 0 then 'flagged' else 'pending_review' end,
  case when g % 7 = 0 then 'quarantined' else 'visible' end,
  array[(array['spam','targeted_harassment','misinformation','impersonation','copyright','doxxing','self_harm'])[1 + (g % 7)]],
  jsonb_build_object('spam', ((g % 100)::numeric / 100)),
  now() - (g || ' minutes')::interval
from generate_series(1, 300000) g;

insert into privilege_audit_log (actor_account_id, actor_tier, action_type, target_type, target_id, correlation_id, created_at)
select
  ('00000000-0000-4000-8000-' || lpad((g % 40)::text, 12, '0'))::uuid,
  (array['mod','admin','root'])[1 + (g % 3)],
  (array['content_removed','user_restricted','permission_denied','policy_activated','account_created','session_revoked','emergency_state_changed'])[1 + (g % 7)],
  (array['content','user','policy','account','system'])[1 + (g % 5)],
  (7000 + g)::text,
  'cor-' || (g / 4)::text,
  now() - (g || ' seconds')::interval
from generate_series(1, 500000) g;

analyze;
