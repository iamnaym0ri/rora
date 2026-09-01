\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

-- Run this against the managed primary immediately after writes are quiesced.
-- The output is SQL for the standby. It preserves the source sequence high-water
-- mark and also refuses to move below the highest replicated table value.
WITH included_schemas AS (
  SELECT unnest(regexp_split_to_array(:'schema_csv', ',')) AS schema_name
), owned_sequences AS (
  SELECT
    sequence_namespace.nspname AS sequence_schema,
    sequence_class.relname AS sequence_name,
    table_namespace.nspname AS table_schema,
    table_class.relname AS table_name,
    attribute.attname AS column_name,
    sequence_state.last_value,
    sequence_state.start_value
  FROM pg_class AS sequence_class
  JOIN pg_namespace AS sequence_namespace
    ON sequence_namespace.oid = sequence_class.relnamespace
  JOIN included_schemas
    ON included_schemas.schema_name = sequence_namespace.nspname
  JOIN pg_depend AS dependency
    ON dependency.objid = sequence_class.oid
    AND dependency.classid = 'pg_class'::regclass
    AND dependency.refclassid = 'pg_class'::regclass
    AND dependency.deptype IN ('a', 'i')
  JOIN pg_class AS table_class ON table_class.oid = dependency.refobjid
  JOIN pg_namespace AS table_namespace
    ON table_namespace.oid = table_class.relnamespace
  JOIN pg_attribute AS attribute
    ON attribute.attrelid = table_class.oid
    AND attribute.attnum = dependency.refobjsubid
  JOIN pg_sequences AS sequence_state
    ON sequence_state.schemaname = sequence_namespace.nspname
    AND sequence_state.sequencename = sequence_class.relname
  WHERE sequence_class.relkind = 'S'
)
SELECT format(
  'SELECT setval(%L::regclass, GREATEST(%s::bigint, COALESCE((SELECT max(%I)::bigint FROM %I.%I), 0)), true);',
  format('%I.%I', sequence_schema, sequence_name),
  COALESCE(last_value, start_value),
  column_name,
  table_schema,
  table_name
)
FROM owned_sequences
ORDER BY sequence_schema, sequence_name;
