\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

SELECT json_build_object(
  'serverVersionNum', current_setting('server_version_num')::integer,
  'walLevel', current_setting('wal_level'),
  'publicationExists', EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = :'publication_name'
  ),
  'slotExists', EXISTS (
    SELECT 1 FROM pg_replication_slots WHERE slot_name = :'slot_name'
  ),
  'slotActive', COALESCE((
    SELECT active FROM pg_replication_slots WHERE slot_name = :'slot_name'
  ), false),
  'restartLsn', (
    SELECT restart_lsn::text FROM pg_replication_slots WHERE slot_name = :'slot_name'
  ),
  'confirmedFlushLsn', (
    SELECT confirmed_flush_lsn::text FROM pg_replication_slots WHERE slot_name = :'slot_name'
  ),
  'retainedWalBytes', COALESCE((
    SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::bigint
    FROM pg_replication_slots WHERE slot_name = :'slot_name'
  ), 0)
)::text;
