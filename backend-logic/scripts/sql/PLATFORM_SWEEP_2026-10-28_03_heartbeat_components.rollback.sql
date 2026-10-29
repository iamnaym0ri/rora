-- Rollback of PLATFORM_SWEEP 03, data-preserving: the API rollback alone is
-- enough (the old writer never sets `components`, and every reader names its
-- columns). The column and its CHECK stay; this file changes nothing and exists
-- so the release proposal names an explicit, non-destructive rollback.
-- Dropping the column is destructive (it discards recorded summaries) and is a
-- separate owner decision that names a verified backup first.
SELECT 'platform_heartbeats.components kept; no rollback action required' AS note;
