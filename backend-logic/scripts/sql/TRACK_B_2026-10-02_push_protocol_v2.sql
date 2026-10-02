-- Track B, Phase 8B: notification protocol per installation.
--
-- docs/mobile/phase8b-notification-contract-v2.md §2, §3, §9.
--
-- ─── WHAT THIS ADDS ─────────────────────────────────────────────────────────
--
-- One column: which notification protocol the installation's LATEST
-- registration advertised. 1 is every build that exists today; 2 is a build
-- with the native conversation-notification renderer and the display
-- credential store. Latest registration wins, so a downgraded build writes 1
-- again. Whether a protocol-2 installation actually RECEIVES protocol 2 is a
-- separate, server-side decision (`RORA_PUSH_V2_COHORT`); this column only
-- records what the device can render.
--
-- ADDITIVE ONLY. No row is rewritten:
--   - a constant `default 1` on PostgreSQL 11+ is stored in the catalog, not
--     written into existing tuples;
--   - the CHECK is validated by one scan of this small table under the
--     ACCESS EXCLUSIVE lock the ALTER already takes (lock_timeout bounds the
--     wait for it; the scan itself is milliseconds at this size).
--
-- Not personal data and not a credential: a small integer about an app build.
-- Grants are table-level (`TRACK_B_2026-09-23_push_delivery.sql`: service_role
-- only, RLS on), so the new column is reachable by the backend's runtime
-- identity and by nothing else, with no new grant.
--
-- Inventories, checked and unchanged:
--   - deletion (`roraArch/contracts/accountDeletion.js`): the table is purged
--     by `user_id`, so the column goes with the row;
--   - retention (`mobileRetentionService.cleanupPushRetention`): deletes rows;
--   - release preflight (`mobile_release_prerequisites_v1`): deliberately NOT
--     extended. Nothing requires this column at boot: the code reads it
--     tolerantly and treats its absence as "every installation is protocol 1",
--     so code may be deployed before this migration and activation cannot get
--     ahead of it.
--
-- Rollback: none needed for safety (the column is inert while the cohort is
-- unset). If it must go: `alter table public.push_installations drop column
-- protocol;` after unsetting the cohort; the code then answers protocol 1.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-02_push_protocol_v2.sql

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.push_installations
  add column if not exists protocol smallint not null default 1
    constraint push_installations_protocol_known check (protocol in (1, 2));

comment on column public.push_installations.protocol is
  'Notification protocol the latest registration advertised: 1 (fixed generic copy, every build before Phase 8B v2) or 2 (conversation notifications with display details). Receiving protocol 2 additionally requires the server activation cohort.';

commit;

-- PostgREST caches the schema; tell it the column exists. Harmless when no
-- PostgREST listens. (A self-hosted Supabase stack also reloads on DDL by its
-- event trigger; this is the explicit form.)
notify pgrst, 'reload schema';
