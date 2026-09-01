\set ON_ERROR_STOP on
\getenv rollback_approved STANDBY_ROLLBACK_APPROVED
\getenv slot_name STANDBY_SLOT_NAME

SELECT :'rollback_approved' = 'YES' AS rollback_is_approved
\gset
\if :rollback_is_approved
\else
  \echo 'Refusing slot drop: STANDBY_ROLLBACK_APPROVED must equal YES.'
  \quit 3
\endif

SELECT EXISTS (
  SELECT 1 FROM pg_replication_slots
  WHERE slot_name = :'slot_name' AND active
) AS slot_is_active
\gset
\if :slot_is_active
  \echo 'Refusing slot drop: the replication slot is active.'
  \quit 3
\endif

SELECT pg_drop_replication_slot(:'slot_name')
WHERE EXISTS (
  SELECT 1 FROM pg_replication_slots WHERE slot_name = :'slot_name'
);
