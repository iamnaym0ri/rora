-- RETIRE THE PRE-REWRITE URL SNAPSHOTS — schema `migration_backup`
--
-- What the copy was for. Rollback material for the self-hosted Storage URL
-- canonicalization stage of 2026-08-30. Its own plan scheduled the removal:
-- rora-infra/migrations/storage/STORAGE-URL-FINALIZATION-REPORT.md, "Cleanup
-- after cutover: drop schema migration_backup", and the schema comment reads
-- "Safe to drop once cutover is complete". Production cut over on 2026-09-03.
--
-- Inventory by purpose (read-only survey of production, 2026-09-14), not by age:
-- 16 tables, 384 rows. 381 rows still exist in their live tables and are equal
-- to them in every column except two post counters, one embedding job's
-- status/attempts and one Verse sub-account settings document, so they add no
-- rollback information. The other 3 rows are expired session payloads that
-- exist nowhere else and serve nothing. No function, view, foreign key,
-- publication or policy refers to the schema; anon, authenticated and
-- service_role have no USAGE on it; no application code reads it. The copies
-- sit outside deletion processing and the field encryption rollout, so a
-- person who deletes a message or an account would still be present here.
--
-- Physical history. The rows remain inside the encrypted same-server recovery
-- points taken before this migration until those points expire (seven daily
-- points), and in WAL until it is recycled. A restore from such a point brings
-- the schema back together with a ledger that lacks this id; re-running the
-- compatible migrations retires it again. Copies outside this database (the
-- plaintext dump beside the finalization report, the frozen managed project,
-- the stopped local stack) are not touched by this file.
--
-- Refuses rather than cascades: every table is named, nothing uses CASCADE, and
-- the schema drop fails if anything not inventoried is still inside it.

DROP TABLE IF EXISTS
  migration_backup.dm_messages,
  migration_backup.friend_activity_events,
  migration_backup.inbox_events,
  migration_backup.main_messages,
  migration_backup.notifications,
  migration_backup.rora_posts,
  migration_backup.saved_content,
  migration_backup.self_verse_target_feature_jobs,
  migration_backup.session,
  migration_backup.user_profiles,
  migration_backup.verse_activity_events,
  migration_backup.verse_aesthetics_seed,
  migration_backup.verse_boards,
  migration_backup.verse_embedding_jobs,
  migration_backup.verse_sub_accounts,
  migration_backup.verse_user_settings;

DROP SCHEMA IF EXISTS migration_backup;
