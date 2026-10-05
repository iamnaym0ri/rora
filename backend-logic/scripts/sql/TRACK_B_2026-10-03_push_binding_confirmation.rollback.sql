-- Rollback of TRACK_B_2026-10-03_push_binding_confirmation.sql.
--
-- Removes the settle function, the partial index and the column. The code
-- tolerates their absence: bindings are then written and delivered to as
-- before the change (a binding whose undo failed twice is again delivered to
-- until its attachment expires).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_push_binding_confirmation.rollback.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP FUNCTION IF EXISTS public.push_settle_unconfirmed_bindings_v1(integer, integer);
DROP INDEX IF EXISTS public.push_installations_unconfirmed_idx;
ALTER TABLE public.push_installations DROP COLUMN IF EXISTS binding_confirmed_at;

COMMIT;

NOTIFY pgrst, 'reload schema';
