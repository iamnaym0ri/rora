-- 062_channel_hub_moderation_audit.sql
--
-- parking2 §5 — Channel Hub trust / moderation / audit foundation.
--
-- Adds three per-verse tables that back the verse-scoped moderation
-- queue, immutable moderation action trail, and broader owner audit
-- history surfaced by the Channel Hub Command Panel. These complement
-- (do not replace) the global `content_reports` + `moderation_events`
-- pipeline owned by moderationArch — those still drive platform-wide
-- enforcement; the tables below own verse-internal review.
--
-- Run order: must run after the verses, verse_chat_messages, and
-- verse_chat_channels tables exist. Safe to re-run (IF NOT EXISTS guards).

-- ─── verse_moderation_reports ───────────────────────────────────────
create table if not exists public.verse_moderation_reports (
  id                  bigserial primary key,
  verse_id            bigint  not null,
  channel_id          bigint  null,
  room_id             bigint  null,
  message_id          text    null,
  reported_user_id    bigint  null,
  reporter_user_id    bigint  not null,
  target_type         text    not null,
  reason              text    not null,
  details             text    null,
  status              text    not null default 'open',
  severity            text    not null default 'normal',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  resolved_at         timestamptz null,
  resolved_by         bigint  null,
  resolution_note     text    null,
  metadata            jsonb   not null default '{}'::jsonb,

  constraint verse_moderation_reports_target_type_check
    check (target_type in ('message','channel','user','verse')),
  constraint verse_moderation_reports_status_check
    check (status in ('open','reviewing','resolved','dismissed','escalated')),
  constraint verse_moderation_reports_severity_check
    check (severity in ('low','normal','high','urgent')),
  constraint verse_moderation_reports_target_present_check
    check (
      (target_type = 'verse')
      or (target_type = 'message'  and message_id is not null)
      or (target_type = 'channel'  and channel_id is not null)
      or (target_type = 'user'     and reported_user_id is not null)
    )
);

create index if not exists verse_moderation_reports_verse_status_created_idx
  on public.verse_moderation_reports (verse_id, status, created_at desc);
create index if not exists verse_moderation_reports_verse_channel_created_idx
  on public.verse_moderation_reports (verse_id, channel_id, created_at desc);
create index if not exists verse_moderation_reports_reported_user_idx
  on public.verse_moderation_reports (reported_user_id, created_at desc);
create index if not exists verse_moderation_reports_reporter_user_idx
  on public.verse_moderation_reports (reporter_user_id, created_at desc);

-- ─── verse_moderation_actions ───────────────────────────────────────
-- Immutable per-report action trail. No updates; append-only.
create table if not exists public.verse_moderation_actions (
  id              bigserial primary key,
  report_id       bigint not null
    references public.verse_moderation_reports(id) on delete cascade,
  verse_id        bigint not null,
  actor_user_id   bigint not null,
  action          text   not null,
  from_status     text   null,
  to_status       text   null,
  note            text   null,
  created_at      timestamptz not null default now(),
  metadata        jsonb  not null default '{}'::jsonb,

  constraint verse_moderation_actions_action_check
    check (action in (
      'created','assigned','status_changed','dismissed',
      'resolved','escalated','note_added'
    ))
);

create index if not exists verse_moderation_actions_report_created_idx
  on public.verse_moderation_actions (report_id, created_at desc);
create index if not exists verse_moderation_actions_verse_created_idx
  on public.verse_moderation_actions (verse_id, created_at desc);
create index if not exists verse_moderation_actions_actor_created_idx
  on public.verse_moderation_actions (actor_user_id, created_at desc);

-- ─── verse_audit_events ─────────────────────────────────────────────
-- Owner-visible audit history. Broader than moderation; receives
-- moderation events plus optional channel/room/pin/access/design/setup
-- events. Append-only.
create table if not exists public.verse_audit_events (
  id              bigserial primary key,
  verse_id        bigint not null,
  actor_user_id   bigint null,
  event_type      text   not null,
  entity_type     text   null,
  entity_id       text   null,
  summary         text   not null,
  created_at      timestamptz not null default now(),
  metadata        jsonb  not null default '{}'::jsonb
);

create index if not exists verse_audit_events_verse_created_idx
  on public.verse_audit_events (verse_id, created_at desc);
create index if not exists verse_audit_events_verse_type_created_idx
  on public.verse_audit_events (verse_id, event_type, created_at desc);
create index if not exists verse_audit_events_actor_created_idx
  on public.verse_audit_events (actor_user_id, created_at desc);

-- ─── updated_at maintenance trigger for reports ─────────────────────
create or replace function public.verse_moderation_reports_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_verse_moderation_reports_touch
  on public.verse_moderation_reports;
create trigger trg_verse_moderation_reports_touch
  before update on public.verse_moderation_reports
  for each row
  execute function public.verse_moderation_reports_touch_updated_at();
