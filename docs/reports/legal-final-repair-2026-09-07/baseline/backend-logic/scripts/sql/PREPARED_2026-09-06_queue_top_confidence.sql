-- PREPARED — NOT APPLIED.
--
-- Admin-portal repair pass R3 / F-15. Written so the queue's "highest
-- confidence first" sort can become a real dataset sort, and deliberately left
-- unapplied: this repair pass is local, and production migrations are outside
-- its scope. Until an operator applies it, `listByDecisionState` reports
-- `sortScope: "page"` for confidence and the portal says the sort covers the
-- loaded page — which is true — instead of implying it covers the queue.
--
-- WHY A COLUMN AND NOT AN EXPRESSION
--
-- The value an operator sorts by is the LARGEST number inside the
-- `confidence_scores` jsonb, whose keys are open: `user_report`, `nsfw`,
-- `text_classifier`, whatever a future detector emits. PostgREST cannot order
-- by an arbitrary expression over jsonb, and even server-side the fold is not
-- indexable inline. A generated column materialises the fold once per write and
-- gives the planner something to index.
--
-- `jsonb_each_text` over a non-object (a scalar, an array, NULL) raises rather
-- than returning zero rows, and rows written before this column existed carry
-- every shape, so the fold guards the type and coerces per value. A value that
-- is not a finite number contributes nothing; a row with no usable score gets
-- NULL, not 0 — an absent score and a zero score are different facts and this
-- pass does not let one masquerade as the other.
--
-- VERIFY BEFORE APPLYING (memory: never trust an "UNAPPLIED" note — this repo
-- has no migration ledger):
--   select column_name from information_schema.columns
--    where table_name = 'moderation_subject_state' and column_name = 'top_confidence';
--   select indexname from pg_indexes
--    where tablename = 'moderation_subject_state' and indexname like '%top_confidence%';
--
-- ROLLBACK is at the bottom.

begin;

-- ─── 1. The fold ────────────────────────────────────────────────────────────
-- IMMUTABLE because a generated column requires it: same jsonb in, same numeric
-- out, no reads of anything else.

create or replace function public.moderation_top_confidence(scores jsonb)
returns numeric
language sql
immutable
parallel safe
as $$
  select max(v)
  from (
    select case
             when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric
             when jsonb_typeof(e.value) = 'string'
                  and (e.value #>> '{}') ~ '^-?[0-9]+(\.[0-9]+)?$'
               then (e.value #>> '{}')::numeric
             else null
           end as v
    from jsonb_each(
           case when jsonb_typeof(scores) = 'object' then scores else '{}'::jsonb end
         ) as e
  ) folded
$$;

comment on function public.moderation_top_confidence(jsonb) is
  'Largest numeric value in a moderation confidence_scores object; NULL when the object holds no usable score. Open key set by design.';

-- ─── 2. The column ──────────────────────────────────────────────────────────
-- Adding a stored generated column rewrites the table. `moderation_subject_state`
-- is small (one row per moderated subject) but this still takes an ACCESS
-- EXCLUSIVE lock: apply it in a maintenance window, not during a review shift.

alter table public.moderation_subject_state
  add column if not exists top_confidence numeric
  generated always as (public.moderation_top_confidence(confidence_scores)) stored;

comment on column public.moderation_subject_state.top_confidence is
  'Generated. Highest confidence in confidence_scores, so the review queue can sort by it across the dataset rather than within a page. NULL = no usable score, which is not the same as 0.';

-- ─── 3. The indexes ─────────────────────────────────────────────────────────
-- The queue always sorts within one decision_state and pages with `id` as the
-- tie-breaker, so the index leads with the filter and carries the full sort key.
-- NULLS LAST on the descending index keeps unscored rows out of the front of
-- "highest confidence first"; the ascending index mirrors it.
--
-- CONCURRENTLY cannot run inside a transaction block. Run these two statements
-- SEPARATELY, after committing the above.

-- ─── 4. Grants ──────────────────────────────────────────────────────────────
-- New columns do not inherit table grants automatically in every configuration
-- here (memory: a new-table GRANT trap has bitten this repo before). The
-- generated column is derived from a column these roles can already read, so
-- this grants nothing new in substance.

grant select (top_confidence) on public.moderation_subject_state to service_role;

commit;

-- Run OUTSIDE the transaction, one at a time:
--
-- create index concurrently if not exists moderation_subject_state_state_conf_desc_idx
--   on public.moderation_subject_state (decision_state, top_confidence desc nulls last, id desc);
--
-- create index concurrently if not exists moderation_subject_state_state_conf_asc_idx
--   on public.moderation_subject_state (decision_state, top_confidence asc nulls last, id asc);
--
-- Then verify the planner actually uses one before trusting the sort at scale:
--   explain (analyze, buffers)
--   select * from public.moderation_subject_state
--    where decision_state = 'pending'
--    order by top_confidence desc nulls last, id desc
--    limit 50;

-- ─── ROLLBACK ───────────────────────────────────────────────────────────────
-- drop index concurrently if exists moderation_subject_state_state_conf_desc_idx;
-- drop index concurrently if exists moderation_subject_state_state_conf_asc_idx;
-- alter table public.moderation_subject_state drop column if exists top_confidence;
-- drop function if exists public.moderation_top_confidence(jsonb);
--
-- Reverting the column reverts the sort to page scope, which the code already
-- reports honestly; no application change is needed to roll back.

-- ─── APPLICATION SIDE, once applied ─────────────────────────────────────────
-- In backend-logic/moderationArch/moderation/repository.js, add to QUEUE_SORTS:
--   "confidence-desc": { column: "top_confidence", ascending: false, nullsFirst: false },
--   "confidence-asc":  { column: "top_confidence", ascending: true,  nullsFirst: false },
-- and pass `nullsFirst` through to `.order(...)`. Add both keys to
-- QUEUE_SORT_VOCABULARY in privQueryContract.js. `sortScope` then becomes
-- "dataset" for them with no further change.
