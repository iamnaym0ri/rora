-- Migration 47 (PLATFORM-SWEEP round 2.2.7; android #2235 R227-492-CANONICAL-POST / PS-FUNC-WEB-492; pre-approved):
-- the author's exact receipt for a staged post whose create response was lost.
--
-- Migration 26 records the ONE parent row that consumed each composer stage (composer_stage_consumers, written only by
-- its trigger, RLS on, no privilege for any API role). The API's stage status answered `published` without naming
-- that parent, so a composer whose create response was lost could not adopt its canonical post. This adds ONE narrow
-- read for the API, with no table privilege change:
--   composer_stage_consumer_v1(p_owner, p_request_keys)  the consuming parent of each named stage, only for stages
--                                                         owned by p_owner (the API passes the session's account);
--                                                         1-6 keys (a composer's slot limit); anything else: no rows.
--   SECURITY DEFINER, STABLE, search_path pinned; EXECUTE for service_role (the API) only.
-- Sensitivity: SENSITIVE (a definer read over a table no API role may read). No table, column, constraint, RLS or
-- table-grant change; no row written; no backfill. Locks: none beyond the catalog.
-- Runtime identity (D-066): no table is created; the proof reads through service_role.
-- Rollback (..._47_composer_stage_consumer_read.rollback.sql): drops the function; nothing else.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.composer_stage_consumers') IS NULL OR to_regclass('public.media_upload_stages') IS NULL THEN
    RAISE EXCEPTION 'migration_47_requires_migration_26';
  END IF;
  IF to_regprocedure('public.composer_stage_consumer_v1(bigint, text[])') IS NOT NULL THEN
    RAISE EXCEPTION 'migration_47_already_applied';
  END IF;
END $$;

CREATE FUNCTION public.composer_stage_consumer_v1(p_owner bigint, p_request_keys text[])
RETURNS TABLE (request_key text, parent_table text, parent_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
  SELECT st.request_key, c.parent_table, c.parent_id
    FROM public.media_upload_stages st
    JOIN public.composer_stage_consumers c ON c.stage_id = st.id
   WHERE p_owner > 0
     AND cardinality(p_request_keys) BETWEEN 1 AND 6
     AND st.owner_user_id = p_owner
     AND st.request_key = ANY (p_request_keys)
$$;
REVOKE ALL ON FUNCTION public.composer_stage_consumer_v1(bigint, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.composer_stage_consumer_v1(bigint, text[]) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.composer_stage_consumer_v1(bigint, text[]) TO service_role;
COMMENT ON FUNCTION public.composer_stage_consumer_v1(bigint, text[]) IS
  'PS-FUNC-WEB-492: the consuming parent of the caller''s own composer stages (API only; owner-scoped; 1-6 keys).';

COMMIT;
