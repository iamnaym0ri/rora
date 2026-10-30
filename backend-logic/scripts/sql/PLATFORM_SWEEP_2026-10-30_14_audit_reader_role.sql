-- PLATFORM-SWEEP migration 14 (PS-OPS-INFRA-048, owner decision C5, 29 Oct 2026):
-- a dedicated read-only audit role for the sweep's production reads, so they no
-- longer use the privileged backend connection kept on rora-Server.
--
-- What the role can do:
--   * read the system catalog and statistics (as every role can: pg_class,
--     pg_policies, pg_proc, aclexplode, has_*_privilege, pg_stat_*);
--   * count rows of any user relation, optionally since a timestamp
--     (sweep_audit.row_count);
--   * count rows per value of an enum or boolean column, or of a text status
--     column listed in sweep_audit.countable_columns (sweep_audit.value_counts),
--     refusing a column with more than 100 distinct values or a value longer
--     than 64 characters, so a mislisted free-text column cannot leak content.
-- What it cannot do: SELECT any row of an application table, write anything,
-- create objects, bypass RLS, or log in at all until the owner sets its
-- password in the granted session. It keeps what PUBLIC has (as every role
-- does; live read r048-audit-role-prereq-results.json lists those names).
--
-- Sensitivity: SENSITIVE (a new login role: auth semantics). Pre-approved by
-- the owner (28 Oct, A3). Rollback: the paired .rollback.sql drops only this
-- migration's own role and schema; no application data is touched.
-- Live prerequisites (read 30 Oct, read-only): PostgreSQL 17.6; the runner is
-- postgres with CREATEROLE (not superuser); neither name exists.

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_audit_ro') THEN
    RAISE EXCEPTION 'migration 14: role rora_audit_ro already exists';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'sweep_audit') THEN
    RAISE EXCEPTION 'migration 14: schema sweep_audit already exists';
  END IF;
  IF (SELECT r.rolsuper OR r.rolcreaterole FROM pg_roles r WHERE r.rolname = current_user) IS NOT TRUE THEN
    RAISE EXCEPTION 'migration 14: the runner cannot create roles';
  END IF;
END $$;

-- No password: the role cannot log in by password until the owner runs
-- \password rora_audit_ro in the granted session. The value never enters git.
CREATE ROLE rora_audit_ro WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3;
ALTER ROLE rora_audit_ro SET default_transaction_read_only = on;
ALTER ROLE rora_audit_ro SET statement_timeout = '30s';
ALTER ROLE rora_audit_ro SET lock_timeout = '2s';
ALTER ROLE rora_audit_ro SET idle_in_transaction_session_timeout = '60s';

CREATE SCHEMA sweep_audit;
REVOKE ALL ON SCHEMA sweep_audit FROM PUBLIC;
GRANT USAGE ON SCHEMA sweep_audit TO rora_audit_ro;

-- Text columns whose values are server-defined codes (CHECK lists or code
-- vocabularies), never user text. Enum and boolean columns need no entry.
CREATE TABLE sweep_audit.countable_columns (
  table_schema name NOT NULL,
  table_name name NOT NULL,
  column_name name NOT NULL,
  reason text NOT NULL CONSTRAINT countable_columns_reason CHECK (length(btrim(reason)) > 0),
  PRIMARY KEY (table_schema, table_name, column_name)
);
REVOKE ALL ON sweep_audit.countable_columns FROM PUBLIC;
GRANT SELECT ON sweep_audit.countable_columns TO rora_audit_ro;

INSERT INTO sweep_audit.countable_columns (table_schema, table_name, column_name, reason) VALUES
  ('public', 'account_cleanup_steps', 'status', 'deletion cleanup step state'),
  ('public', 'account_cleanup_steps', 'error_code', 'server error code'),
  ('public', 'account_deletion_requests', 'status', 'deletion request state (D1)'),
  ('public', 'account_deletion_requests', 'reason_code', 'server reason code'),
  ('public', 'account_deletion_requests', 'last_error_code', 'server error code'),
  ('public', 'child_safety_cases', 'state', 'case state (L4)'),
  ('public', 'child_safety_cases', 'external_report_status', 'report filing state (L4)'),
  ('public', 'content_reports', 'status', 'report queue state'),
  ('public', 'content_reports', 'reason_code', 'report reason code'),
  ('public', 'essential_worker_state', 'error_code', 'server error code'),
  ('public', 'media_admissions', 'state', 'admission state (L1)'),
  ('public', 'media_admissions', 'hold_reason', 'server hold code'),
  ('public', 'media_upload_stages', 'status', 'upload stage state'),
  ('public', 'media_upload_stages', 'rights_status', 'rights state'),
  ('public', 'moderation_media_jobs', 'status', 'media review job state'),
  ('public', 'moderation_subject_state', 'decision_state', 'moderation decision state'),
  ('public', 'moderation_subject_state', 'visibility_state', 'moderation visibility state'),
  ('public', 'verse_moderation_reports', 'status', 'Verse report state'),
  ('public', 'takedown_requests', 'status', 'TAKE IT DOWN request state (012)'),
  ('public', 'held_texts', 'state', 'held text state (011)'),
  ('public', 'held_texts', 'kind', 'held text kind (011)'),
  ('public', 'held_texts', 'surface', 'held text surface code (011)'),
  ('public', 'parent_links', 'state', 'parent link state (904)'),
  ('public', 'parent_link_events', 'kind', 'parent link event kind (904)');

CREATE FUNCTION sweep_audit.countable_relation(p_table regclass)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_kind "char";
  v_schema name;
BEGIN
  IF p_table IS NULL THEN
    RAISE EXCEPTION 'sweep_audit: a relation is required' USING ERRCODE = '22004';
  END IF;
  SELECT c.relkind, n.nspname INTO v_kind, v_schema
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE c.oid = p_table;
  IF v_kind IS NULL OR v_kind NOT IN ('r', 'p', 'm', 'v') THEN
    RAISE EXCEPTION 'sweep_audit: not a countable relation' USING ERRCODE = '42809';
  END IF;
  IF v_schema IN ('pg_catalog', 'information_schema', 'pg_toast', 'sweep_audit') OR v_schema LIKE 'pg\_temp%' OR v_schema LIKE 'pg\_toast\_temp%' THEN
    RAISE EXCEPTION 'sweep_audit: system relations are read through the catalog' USING ERRCODE = '42809';
  END IF;
END
$$;

-- The time window column must be a timestamp or date of the relation.
CREATE FUNCTION sweep_audit.window_predicate(p_table regclass, p_since_column name, p_since timestamptz)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_type regtype;
BEGIN
  IF p_since_column IS NULL AND p_since IS NULL THEN
    RETURN '';
  END IF;
  IF p_since_column IS NULL OR p_since IS NULL THEN
    RAISE EXCEPTION 'sweep_audit: a time window needs both a column and a start' USING ERRCODE = '22023';
  END IF;
  SELECT a.atttypid::regtype INTO v_type
    FROM pg_attribute a
   WHERE a.attrelid = p_table AND a.attname = p_since_column AND a.attnum > 0 AND NOT a.attisdropped;
  IF v_type IS NULL OR v_type NOT IN ('timestamp with time zone'::regtype, 'timestamp without time zone'::regtype, 'date'::regtype) THEN
    RAISE EXCEPTION 'sweep_audit: the window column must be a timestamp or date of the relation' USING ERRCODE = '42804';
  END IF;
  RETURN format(' WHERE %I >= $1', p_since_column);
END
$$;

CREATE FUNCTION sweep_audit.row_count(p_table regclass, p_since_column name DEFAULT NULL, p_since timestamptz DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_where text;
  v_n bigint;
BEGIN
  PERFORM sweep_audit.countable_relation(p_table);
  v_where := sweep_audit.window_predicate(p_table, p_since_column, p_since);
  IF v_where = '' THEN
    EXECUTE format('SELECT count(*) FROM %s', p_table) INTO v_n;
  ELSE
    EXECUTE format('SELECT count(*) FROM %s', p_table) || v_where INTO v_n USING p_since;
  END IF;
  RETURN v_n;
END
$$;

CREATE FUNCTION sweep_audit.value_counts(p_table regclass, p_column name, p_since_column name DEFAULT NULL, p_since timestamptz DEFAULT NULL)
RETURNS TABLE (value text, row_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  v_type oid;
  v_typtype "char";
  v_schema name;
  v_table name;
  v_where text;
  v_sql text;
  v_values text[] := '{}';
  v_counts bigint[] := '{}';
  r record;
BEGIN
  PERFORM sweep_audit.countable_relation(p_table);
  IF p_column IS NULL THEN
    RAISE EXCEPTION 'sweep_audit: a column is required' USING ERRCODE = '22004';
  END IF;
  SELECT a.atttypid, t.typtype INTO v_type, v_typtype
    FROM pg_attribute a JOIN pg_type t ON t.oid = a.atttypid
   WHERE a.attrelid = p_table AND a.attname = p_column AND a.attnum > 0 AND NOT a.attisdropped;
  IF v_type IS NULL THEN
    RAISE EXCEPTION 'sweep_audit: no such column' USING ERRCODE = '42703';
  END IF;
  SELECT n.nspname, c.relname INTO v_schema, v_table
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = p_table;
  IF v_typtype IS DISTINCT FROM 'e' AND v_type IS DISTINCT FROM 'boolean'::regtype::oid THEN
    IF v_type NOT IN ('text'::regtype::oid, 'character varying'::regtype::oid, 'character'::regtype::oid)
       OR NOT EXISTS (SELECT 1 FROM sweep_audit.countable_columns cc
                       WHERE cc.table_schema = v_schema AND cc.table_name = v_table AND cc.column_name = p_column) THEN
      RAISE EXCEPTION 'sweep_audit: the column is not an enum, a boolean or a listed status column' USING ERRCODE = '42501';
    END IF;
  END IF;
  v_where := sweep_audit.window_predicate(p_table, p_since_column, p_since);
  v_sql := format('SELECT %I::text AS v, count(*) AS n FROM %s', p_column, p_table) || v_where || ' GROUP BY 1 ORDER BY 1 LIMIT 101';
  FOR r IN EXECUTE v_sql USING p_since LOOP
    IF coalesce(length(r.v), 0) > 64 THEN
      RAISE EXCEPTION 'sweep_audit: a value is longer than a status code; refusing' USING ERRCODE = '22001';
    END IF;
    v_values := v_values || r.v;
    v_counts := v_counts || r.n;
  END LOOP;
  IF coalesce(array_length(v_values, 1), 0) > 100 THEN
    RAISE EXCEPTION 'sweep_audit: more than 100 distinct values; not a status column' USING ERRCODE = '54000';
  END IF;
  RETURN QUERY SELECT u.v, u.n FROM unnest(v_values, v_counts) AS u(v, n);
END
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA sweep_audit FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sweep_audit.row_count(regclass, name, timestamptz) TO rora_audit_ro;
GRANT EXECUTE ON FUNCTION sweep_audit.value_counts(regclass, name, name, timestamptz) TO rora_audit_ro;
-- The two helpers are called only from inside the definer functions.

COMMENT ON ROLE rora_audit_ro IS 'PLATFORM-SWEEP PS-OPS-INFRA-048: read-only audit reads (catalog, counts). Password set by the owner; never in git.';
COMMENT ON SCHEMA sweep_audit IS 'PLATFORM-SWEEP PS-OPS-INFRA-048: count-only functions for rora_audit_ro.';

COMMIT;
