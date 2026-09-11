-- PREPARED — NOT APPLIED.
--
-- Admin-portal repair pass R5. R3 and R5 turned browser-side filters into real
-- server predicates, so these queries now run against whole tables instead of
-- against fifty already-loaded rows. This is the index work that follows, and
-- it is deliberately left unapplied: this repair pass is local, and production
-- migrations are outside its scope.
--
-- EVERY INDEX BELOW WAS MEASURED, NOT ASSUMED.
--
-- The recon asserted that "an index on lower(username) accelerates the username
-- lookup". That is false, and the measurement says so plainly: with
-- `rora_lower_username_idx` in place, both `username ILIKE '%x%'` and
-- `username ILIKE 'x%'` stayed sequential scans at an IDENTICAL cost of 5361.51
-- and 2,859 buffers. The expression does not match the predicate, and the
-- default `text_ops` operator class cannot serve `ILIKE` at all. That index is
-- NOT in this file.
--
-- Measured on PostgreSQL 17.6 (supabase/postgres:17.6.1.136) in a disposable
-- container, against synthetic volume: 200,201 accounts, 300,040 moderation
-- subjects, 500,000 audit events. Full plans and the harness that produced them
-- are in docs/reports/admin-portal-repair-2026-09-06/index-plan-report.md.
--
-- WHETHER TO APPLY THIS AT ALL is an operator's decision about production
-- volume, not a consequence of the code change. The absence of an index is not
-- a defect: every query here is correct without one, and on tables of a few
-- thousand rows a sequential scan is the right plan. Apply when the tables are
-- large enough for the plans below to matter.
--
-- VERIFY BEFORE APPLYING (memory: never trust an "UNAPPLIED" note; this repo
-- keeps no migration ledger):
--   select indexname from pg_indexes
--    where tablename in ('rora','moderation_subject_state','privilege_audit_log')
--    order by tablename, indexname;
--
-- Every CREATE INDEX below is CONCURRENTLY and therefore cannot run inside a
-- transaction block. Run them ONE AT A TIME. A failed concurrent build leaves
-- an INVALID index that must be dropped before retrying:
--   select indexrelid::regclass from pg_index where not indisvalid;

-- ─── 1. Username search (R5) ────────────────────────────────────────────────
--
-- `/users/search` matches `username ILIKE '%q%'` — substring, not prefix,
-- deliberately: an operator investigating an account usually has a fragment.
-- Only a trigram GIN serves a leading wildcard.
--
--   MEASURED  cost 5361.51 -> 135.36, buffers 2,859 -> 15   (190x fewer)
--   The numeric-handle case `@1234` that the old search could not reach at all:
--             buffers 22.

create extension if not exists pg_trgm;

create index concurrently if not exists rora_username_trgm_idx
  on public.rora using gin (username gin_trgm_ops);

-- Email lookup uses the same operator against the same shape. Included only if
-- email search is actually exercised — it is a privileged-only path and is
-- currently the least-used of the three.
-- create index concurrently if not exists rora_email_trgm_idx
--   on public.rora using gin (email gin_trgm_ops);

-- ─── 2. The review queue (R3 / F-15) ────────────────────────────────────────
--
-- The queue always filters by `decision_state` and orders by
-- `updated_at DESC, id DESC`. Two composites, because neither serves the
-- other's case:
--
--   MEASURED, decision_state only:
--     without  cost 13033, buffers 7,231 (parallel seq scan + top-N heapsort)
--     with     cost 7.17,  buffers 52
--
--   MEASURED, decision_state + origin_architecture:
--     without  cost 11129, buffers 7,231
--     with     cost 16.52, buffers 8    (~900x fewer)
--
-- The origin composite ALSO serves the exact `count(*)` the repaired list
-- endpoints ask for, as an Index Only Scan — which is what makes returning a
-- real total affordable rather than a second full scan per page.

create index concurrently if not exists moderation_subject_state_state_updated_idx
  on public.moderation_subject_state (decision_state, updated_at desc, id desc);

create index concurrently if not exists moderation_subject_state_state_origin_updated_idx
  on public.moderation_subject_state (decision_state, origin_architecture, updated_at desc, id desc);

-- Reason-code filtering is `reason_codes @> array[code]` on a text[] column.
--
-- This one is subtle and the measurement decided it. For a COMMON code the
-- planner correctly IGNORES this index and walks the ordered composite above,
-- filtering as it goes — with ORDER BY + LIMIT that beats a bitmap scan plus a
-- full sort. For a SELECTIVE code it uses this index and the difference is
-- large:
--
--   MEASURED, rare code (40 of 300,040 rows):
--     without  buffers 7,509
--     with     buffers 43     (175x fewer)
--
-- So it earns its 464 kB: the planner picks correctly per selectivity, and
-- without it the rare-code case — which is the one an operator runs during an
-- incident — falls back to a full parallel scan.

create index concurrently if not exists moderation_subject_state_reason_codes_gin_idx
  on public.moderation_subject_state using gin (reason_codes);

-- ─── 3. The audit log (R3 / F-16, R5) ───────────────────────────────────────
--
-- Three predicates became real in this pass, each with its own shape.
--
--   action_type + time window, ordered:
--     MEASURED  cost 12330 -> 112.64, buffers 6,837 -> 13
--   exact target (type + id), ordered:
--     MEASURED  cost 10874 -> 8.50,   buffers 6,749 -> 3
--   correlation chain, ordered ascending:
--     MEASURED  cost 10354 -> 20.26,  buffers 6,749 -> 4

create index concurrently if not exists privilege_audit_log_action_created_idx
  on public.privilege_audit_log (action_type, created_at desc, id desc);

create index concurrently if not exists privilege_audit_log_target_created_idx
  on public.privilege_audit_log (target_type, target_id, created_at desc);

create index concurrently if not exists privilege_audit_log_correlation_idx
  on public.privilege_audit_log (correlation_id, created_at);

-- An `actor_account_id` index is NOT included. The `view_own_audit` scope
-- filters by actor AND is already bounded by that actor's own activity, and the
-- `view_full_audit` scope rarely filters by actor alone. Add one only if a
-- measured plan shows it is needed; an index nobody's query reaches is write
-- amplification with no reader.

-- ─── ROLLBACK ───────────────────────────────────────────────────────────────
-- Every index here is additive: dropping one changes plans, never answers.
--
-- drop index concurrently if exists public.rora_username_trgm_idx;
-- drop index concurrently if exists public.moderation_subject_state_state_updated_idx;
-- drop index concurrently if exists public.moderation_subject_state_state_origin_updated_idx;
-- drop index concurrently if exists public.moderation_subject_state_reason_codes_gin_idx;
-- drop index concurrently if exists public.privilege_audit_log_action_created_idx;
-- drop index concurrently if exists public.privilege_audit_log_target_created_idx;
-- drop index concurrently if exists public.privilege_audit_log_correlation_idx;
--
-- `pg_trgm` is left in place; other features may depend on it.

-- ─── AFTER APPLYING ─────────────────────────────────────────────────────────
-- Confirm the planner actually reaches them at production volume and cardinality
-- — an index that exists and is never chosen is pure cost:
--   select indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid))
--     from pg_stat_user_indexes
--    where relname in ('rora','moderation_subject_state','privilege_audit_log')
--    order by idx_scan;
