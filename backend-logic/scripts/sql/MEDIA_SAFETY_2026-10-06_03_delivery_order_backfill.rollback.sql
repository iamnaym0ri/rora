-- Rollback for MEDIA_SAFETY_2026-10-06_03_delivery_order_backfill.sql: deliberately a no-op.
--
-- The fill wrote visible_at = created_at on rows that had no admission. That
-- value means exactly what NULL-without-admission means to every reader
-- ("visible since created_at"), so there is nothing to undo semantically, and
-- a reverse rewrite could not tell a filled row from one the 02 trigger
-- stamped. The values disappear with the column when
-- MEDIA_SAFETY_2026-10-06_02_delivery_order.rollback.sql runs. No catalog
-- object was created (the trigger disable/enable is net zero).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_03_delivery_order_backfill.rollback.sql

SELECT 'MEDIA_SAFETY_2026-10-06_03_delivery_order_backfill: nothing to roll back' AS note;
