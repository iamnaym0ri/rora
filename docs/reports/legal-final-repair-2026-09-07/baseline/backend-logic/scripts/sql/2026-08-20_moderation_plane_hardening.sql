-- Command Panel V2, Phase 5b.1 — moderation plane hardening.
--
-- ONE transaction, THREE changes, on two tables that hold ZERO rows. Every one
-- of these is free today and expensive later, which is why they are bundled.
--
-- ═══ 1. A REPORT CAN NAME A NON-HUMAN REPORTER ═════════════════════════════
--
-- `reporter_user_id bigint NOT NULL` is the defect 5b §J3 recorded: the Verse
-- moderation plane has no way to say "a machine filed this", while the PLATFORM
-- plane already can — `moderation_events.actor_type` / `actor_id` are nullable
-- text. 5b worked around it with a configured platform actor id, which put a
-- real person's id on a machine's finding unless an operator remembered to
-- configure one, and stalled the service's cursor when they did not.
--
-- THE SHAPE MIRRORS THE PLATFORM PLANE, THE VOCABULARY DOES NOT.
--
--   * SHAPE: a `type` plus a `ref`, exactly `moderation_events.(actor_type,
--     actor_id)`. That is what 5b §J3 pointed at and it is not re-invented here.
--   * VOCABULARY: `moderation_events.actor_type` holds `root` and `system` —
--     PRIVILEGE TIERS, because that table records what platform staff did. This
--     table records who raised a Verse-local report, so its vocabulary is actor
--     KINDS: `user`, `service`, `operator`. Copying `root`/`system` into a Verse
--     report would import a privilege model this plane does not have.
--
-- WHY THREE COLUMNS RATHER THAN TWO. The existing `reporter_user_id bigint` is
-- read by live code and cannot be dropped (and dropping is not authorized), so
-- the typed column stays and carries the user case. `reporter_type` says which
-- case, and `reporter_ref` names the actor in every case that is not a user.
-- A coherence CHECK makes exactly one of them populated, in the same spirit as
-- Phase 3's `value_state` shape rule: a field is legal only in the state that
-- admits it, enforced by the database rather than by convention.
--
-- WHY A CLOSED CHECK RATHER THAN FREE TEXT. Phase 3's own rule: a small stable
-- closed set is a database CHECK; an extensible token vocabulary is validated by
-- the application. "Who raised this report" is small and stable — it is a person,
-- a bound service, or a platform operator — and there is no fourth kind that
-- does not already fit one of those.
--
-- DEFAULT `'user'`, so every existing writer keeps working unchanged. With zero
-- rows the default is only ever applied to future inserts, and the one caller
-- that means something else (the moderation service) says so explicitly.
--
-- `verse_moderation_actions.actor_user_id` GETS THE SAME TREATMENT, because a
-- finding filed by a machine also writes an action row, and leaving that column
-- NOT NULL would move the defect one table along rather than fixing it.
--
-- ═══ 2. SIX TARGET TYPES THE SERVICE ACCEPTS AND THE DATABASE REJECTS ══════
--
-- `verseModerationService.ensureTargetBelongsToVerse` fully supports `prompt`,
-- `prompt_response`, `presence_trace`, `hearth_drop`, `cadence` and
-- `open_hours_featured_response`, with per-target Verse scoping. The CHECK
-- admits none of them. This is the identical defect
-- `2026-06-21_moderation_report_target_type_fix.sql` cured for `post` and
-- `resource`; the six Hybrid Club types were added afterwards and the constraint
-- was never widened again.
--
-- All six carry their object id in `message_id`, the overloaded object-id column
-- `post` and `resource` already use, so `target_present` widens in step. It is a
-- SECOND constraint and missing it would move a 23514 from one CHECK to another.
--
-- Both widenings are ADDITIVE: the allowed set only grows, so every row that
-- satisfied the old constraint satisfies the new one, and no row is rewritten.
--
-- ═══ 3. THE DEDUPE READ GETS AN INDEX ══════════════════════════════════════
--
-- 5b files a finding only after checking for an existing unresolved report at
-- `(verse_id, target_type, message_id)` with status in
-- `open | reviewing | escalated`. No index covers that.
--
-- PARTIAL, ON THE UNRESOLVED STATUSES ONLY. The dedupe never looks at
-- `resolved` or `dismissed`, and those are precisely the rows that accumulate
-- forever — a full index would grow without bound to serve a query that can
-- never read most of it, and would pay write amplification on every resolution.
-- The partial predicate matches the read's own `IN` list exactly, so the planner
-- can use it.
--
-- ═══ BACKFILL: NONE ════════════════════════════════════════════════════════
--
-- Both tables hold zero rows, measured in preflight rather than assumed, and
-- measured again after. There is no existing row whose `reporter_type` has to be
-- decided, and no report whose target type has to be reclassified.
--
-- ═══ IDEMPOTENCY ═══════════════════════════════════════════════════════════
--
-- Every statement is guarded. `DROP CONSTRAINT IF EXISTS` precedes every `ADD
-- CONSTRAINT`; `ADD COLUMN IF NOT EXISTS` guards both new column pairs;
-- `DROP NOT NULL` is idempotent by definition. `IF NOT EXISTS` cannot repair
-- drift, so a full catalog read-back after apply is mandatory.
--
-- ═══ ROLLBACK (destructive, NOT authorized and NOT executed here) ═══════════
--
--   drop index if exists public.verse_moderation_reports_dedupe_idx;
--   alter table public.verse_moderation_actions drop column actor_ref;
--   alter table public.verse_moderation_actions drop column actor_type;
--   alter table public.verse_moderation_actions alter column actor_user_id set not null;
--   alter table public.verse_moderation_reports drop column reporter_ref;
--   alter table public.verse_moderation_reports drop column reporter_type;
--   alter table public.verse_moderation_reports alter column reporter_user_id set not null;
--   -- and re-narrow both target CHECKs to the six-value forms, which is only
--   -- safe while no report names one of the six new types.
--
-- ═══ THE NO-DDL ALTERNATIVE, AND ITS COST ══════════════════════════════════
--
-- 5b already shipped it: a configured platform user id in an env var. Its costs
-- are what this migration exists to remove — a machine's finding is attributed
-- to whatever account the id names; an unset variable stalls the service's
-- cursor indefinitely; and the Admin alignment work stays blocked, because
-- bridging the two planes needs an identity the Verse plane cannot express.
-- For the six target types there is NO no-DDL alternative at all: the constraint
-- is the thing that is wrong.

begin;

-- ─── 1a. verse_moderation_reports — a reporter that is not a person ─────────

alter table public.verse_moderation_reports
  alter column reporter_user_id drop not null;

alter table public.verse_moderation_reports
  add column if not exists reporter_type text not null default 'user';
alter table public.verse_moderation_reports
  add column if not exists reporter_ref text;

alter table public.verse_moderation_reports
  drop constraint if exists verse_moderation_reports_reporter_type_check;
alter table public.verse_moderation_reports
  add constraint verse_moderation_reports_reporter_type_check
  check (reporter_type in ('user', 'service', 'operator'));

-- Exactly one identity is populated, and it is the one the type names. Phase 3
-- proved this shape in production: without it, a state and a value that
-- contradict each other are storable, and a contradiction that is storable is
-- eventually stored. A `user` report keeps a user id and no ref; every other
-- kind keeps a ref and NO user id, so a machine's finding cannot silently carry
-- a person's identity.
alter table public.verse_moderation_reports
  drop constraint if exists verse_moderation_reports_reporter_shape_check;
alter table public.verse_moderation_reports
  add constraint verse_moderation_reports_reporter_shape_check
  check (
    (reporter_type = 'user'
      and reporter_user_id is not null
      and reporter_ref is null)
    or
    (reporter_type <> 'user'
      and reporter_user_id is null
      and reporter_ref is not null
      and length(reporter_ref) between 1 and 160)
  );

-- ─── 1b. verse_moderation_actions — the same, because a machine's finding
--         writes an action row too ────────────────────────────────────────────

alter table public.verse_moderation_actions
  alter column actor_user_id drop not null;

alter table public.verse_moderation_actions
  add column if not exists actor_type text not null default 'user';
alter table public.verse_moderation_actions
  add column if not exists actor_ref text;

alter table public.verse_moderation_actions
  drop constraint if exists verse_moderation_actions_actor_type_check;
alter table public.verse_moderation_actions
  add constraint verse_moderation_actions_actor_type_check
  check (actor_type in ('user', 'service', 'operator'));

alter table public.verse_moderation_actions
  drop constraint if exists verse_moderation_actions_actor_shape_check;
alter table public.verse_moderation_actions
  add constraint verse_moderation_actions_actor_shape_check
  check (
    (actor_type = 'user'
      and actor_user_id is not null
      and actor_ref is null)
    or
    (actor_type <> 'user'
      and actor_user_id is null
      and actor_ref is not null
      and length(actor_ref) between 1 and 160)
  );

-- ─── 2. The six target types the service has always accepted ───────────────

alter table public.verse_moderation_reports
  drop constraint if exists verse_moderation_reports_target_type_check;
alter table public.verse_moderation_reports
  add constraint verse_moderation_reports_target_type_check
  check (target_type in (
    'message', 'channel', 'user', 'verse', 'post', 'resource',
    -- Hybrid Club targets. `ensureTargetBelongsToVerse` has resolved every one
    -- of these since the Prompt Engine / Presence Trace / Hearth / Open Hours
    -- phases; only this constraint never learned about them.
    'prompt', 'prompt_response', 'presence_trace', 'hearth_drop',
    'cadence', 'open_hours_featured_response'
  ));

-- The second constraint, which must widen in step. Every one of the six carries
-- its object id in `message_id` — the overloaded object-id column `post` and
-- `resource` already use, disambiguated by `target_type`, because this table has
-- no per-kind id column.
alter table public.verse_moderation_reports
  drop constraint if exists verse_moderation_reports_target_present_check;
alter table public.verse_moderation_reports
  add constraint verse_moderation_reports_target_present_check
  check (
    target_type = 'verse'
    or (target_type = 'message'  and message_id is not null)
    or (target_type = 'channel'  and channel_id is not null)
    or (target_type = 'user'     and reported_user_id is not null)
    or (target_type = 'post'     and message_id is not null)
    or (target_type = 'resource' and message_id is not null)
    or (target_type in (
          'prompt', 'prompt_response', 'presence_trace', 'hearth_drop',
          'cadence', 'open_hours_featured_response'
        ) and message_id is not null)
  );

-- ─── 3. The dedupe read's index ────────────────────────────────────────────

create index if not exists verse_moderation_reports_dedupe_idx
  on public.verse_moderation_reports (verse_id, target_type, message_id)
  where status in ('open', 'reviewing', 'escalated');

-- ─── Comments ──────────────────────────────────────────────────────────────

comment on column public.verse_moderation_reports.reporter_type is
  'Who raised this report: user | service | operator. Mirrors the SHAPE of moderation_events.(actor_type, actor_id); the vocabulary is actor kinds, not the platform plane privilege tiers.';
comment on column public.verse_moderation_reports.reporter_ref is
  'Names the reporter when it is not a person — a service key, or an operator id. NULL for a user report, where reporter_user_id carries the identity instead.';
comment on column public.verse_moderation_actions.actor_type is
  'Who performed this action: user | service | operator. A finding filed by a machine writes an action row too.';
comment on column public.verse_moderation_actions.actor_ref is
  'Names the actor when it is not a person. NULL for a user action.';

-- PostgREST caches the schema; new columns are invisible to the runtime client
-- until it reloads. Phase 3's record is that a migration landing is not the same
-- fact as the runtime client being able to use it.
notify pgrst, 'reload schema';

commit;
