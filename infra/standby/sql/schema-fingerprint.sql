\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
\pset fieldsep '\t'

-- Canonical, non-secret schema fingerprint. Supply schema_csv through psql,
-- for example: -v schema_csv=public. Definitions are hashed where embedded
-- newlines would make deterministic line comparison unsafe.
WITH included_schemas AS (
  SELECT unnest(regexp_split_to_array(:'schema_csv', ',')) AS schema_name
), objects AS (
  SELECT
    'table'::text AS object_kind,
    format('%I.%I', namespace.nspname, class.relname) AS object_identity,
    concat_ws('|', class.relkind, class.relpersistence, class.relrowsecurity,
      class.relforcerowsecurity,
      COALESCE(pg_get_partkeydef(class.oid), '')) AS definition
  FROM pg_class AS class
  JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname
  WHERE class.relkind IN ('r', 'p')

  UNION ALL

  SELECT
    'column',
    format('%I.%I.%I', namespace.nspname, class.relname, attribute.attname),
    concat_ws('|', attribute.attnum,
      pg_catalog.format_type(attribute.atttypid, attribute.atttypmod),
      attribute.attnotnull, attribute.attidentity, attribute.attgenerated,
      COALESCE(pg_get_expr(defaults.adbin, defaults.adrelid), ''),
      COALESCE(collation.collname, ''))
  FROM pg_attribute AS attribute
  JOIN pg_class AS class ON class.oid = attribute.attrelid
  JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname
  LEFT JOIN pg_attrdef AS defaults
    ON defaults.adrelid = attribute.attrelid AND defaults.adnum = attribute.attnum
  LEFT JOIN pg_collation AS collation ON collation.oid = attribute.attcollation
  WHERE class.relkind IN ('r', 'p')
    AND attribute.attnum > 0
    AND NOT attribute.attisdropped

  UNION ALL

  SELECT
    'constraint',
    format('%I.%I.%I', namespace.nspname, class.relname, constraint_record.conname),
    pg_get_constraintdef(constraint_record.oid, true)
  FROM pg_constraint AS constraint_record
  JOIN pg_class AS class ON class.oid = constraint_record.conrelid
  JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname

  UNION ALL

  SELECT
    'index',
    format('%I.%I', namespace.nspname, class.relname),
    pg_get_indexdef(class.oid)
  FROM pg_class AS class
  JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname
  WHERE class.relkind IN ('i', 'I')

  UNION ALL

  SELECT
    'function',
    format('%I.%I(%s)', namespace.nspname, procedure.proname,
      pg_get_function_identity_arguments(procedure.oid)),
    concat_ws('|', pg_get_function_result(procedure.oid), language.lanname,
      procedure.provolatile, procedure.prosecdef,
      md5(pg_get_functiondef(procedure.oid)))
  FROM pg_proc AS procedure
  JOIN pg_namespace AS namespace ON namespace.oid = procedure.pronamespace
  JOIN pg_language AS language ON language.oid = procedure.prolang
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname

  UNION ALL

  SELECT
    'policy',
    format('%I.%I.%I', policy.schemaname, policy.tablename, policy.policyname),
    concat_ws('|', policy.permissive, policy.roles::text, policy.cmd,
      md5(COALESCE(policy.qual, '')), md5(COALESCE(policy.with_check, '')))
  FROM pg_policies AS policy
  JOIN included_schemas ON included_schemas.schema_name = policy.schemaname

  UNION ALL

  SELECT
    'sequence',
    format('%I.%I', sequence.schemaname, sequence.sequencename),
    concat_ws('|', sequence.data_type, sequence.start_value,
      sequence.minimum_value, sequence.maximum_value, sequence.increment_by,
      sequence.cycle, sequence.cache_size)
  FROM pg_sequences AS sequence
  JOIN included_schemas ON included_schemas.schema_name = sequence.schemaname

  UNION ALL

  SELECT
    'enum',
    format('%I.%I', namespace.nspname, type_record.typname),
    string_agg(enum.enumlabel, '|' ORDER BY enum.enumsortorder)
  FROM pg_type AS type_record
  JOIN pg_namespace AS namespace ON namespace.oid = type_record.typnamespace
  JOIN pg_enum AS enum ON enum.enumtypid = type_record.oid
  JOIN included_schemas ON included_schemas.schema_name = namespace.nspname
  GROUP BY namespace.nspname, type_record.typname

  UNION ALL

  SELECT
    'extension',
    extension.extname,
    concat_ws('|', extension.extversion, namespace.nspname)
  FROM pg_extension AS extension
  JOIN pg_namespace AS namespace ON namespace.oid = extension.extnamespace
)
SELECT object_kind, object_identity, definition
FROM objects
ORDER BY object_kind, object_identity;
