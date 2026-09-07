-- Support intake: mark what nobody has looked at yet.
--
-- Both `bug_reports` and `feedback_submissions` already carry a `status`, and
-- status is NOT the same question. A report can sit at `open` after three
-- operators have read it and decided it needs no action, and a report nobody
-- has opened at all looks identical. There was no way to answer "what has come
-- in since I last checked" — which is the question an operator actually opens
-- these screens to ask.
--
-- These two columns answer it: `first_viewed_at IS NULL` means new.
--
-- WHY FIRST-VIEW AND NOT PER-OPERATOR UNREAD. Per-operator state would need a
-- join table and would answer "have *I* seen it". At this team size the useful
-- question is "has *anyone* seen it", and a shared queue where two people
-- silently both skip an item is the failure worth preventing. If per-operator
-- unread is wanted later, this column stays correct and a join table can be
-- added beside it.
--
-- Deliberately nullable with no default: existing rows are backfilled to their
-- `updated_at` below, because reports that have already been resolved were
-- obviously seen, and leaving them NULL would flag four closed tickets as new.

begin;

alter table public.bug_reports
  add column if not exists first_viewed_at timestamptz,
  add column if not exists first_viewed_by uuid;

alter table public.feedback_submissions
  add column if not exists first_viewed_at timestamptz,
  add column if not exists first_viewed_by uuid;

comment on column public.bug_reports.first_viewed_at is
  'When any privileged operator first opened this report. NULL means nobody has looked at it yet — which is not the same as its status being open.';
comment on column public.feedback_submissions.first_viewed_at is
  'When any privileged operator first opened this submission. NULL means nobody has looked at it yet.';

-- Backfill: anything already acted on was plainly seen. A report still at its
-- first status is left NULL, because it genuinely may not have been.
update public.bug_reports
   set first_viewed_at = coalesce(updated_at, created_at)
 where first_viewed_at is null
   and status <> 'open';

update public.feedback_submissions
   set first_viewed_at = coalesce(updated_at, created_at)
 where first_viewed_at is null
   and status <> 'open';

-- The list screens filter and count on "not yet viewed", which is a small and
-- shrinking subset — exactly what a partial index is for.
create index if not exists bug_reports_unviewed_idx
  on public.bug_reports (created_at desc)
  where first_viewed_at is null;

create index if not exists feedback_submissions_unviewed_idx
  on public.feedback_submissions (created_at desc)
  where first_viewed_at is null;

grant select, insert, update on public.bug_reports to service_role;
grant select, insert, update on public.feedback_submissions to service_role;

commit;

-- ─── ROLLBACK ───────────────────────────────────────────────────────────────
-- Dropping these loses only the read marks; every report and its status remain.
--
-- drop index if exists public.bug_reports_unviewed_idx;
-- drop index if exists public.feedback_submissions_unviewed_idx;
-- alter table public.bug_reports drop column if exists first_viewed_at, drop column if exists first_viewed_by;
-- alter table public.feedback_submissions drop column if exists first_viewed_at, drop column if exists first_viewed_by;
