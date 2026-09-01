\set ON_ERROR_STOP on

-- Activation is deliberately guarded. The connection string is read from the
-- environment inside psql so it never appears in source or process arguments.
\getenv activation_approved STANDBY_ACTIVATION_APPROVED
\getenv publication_name STANDBY_PUBLICATION_NAME
\getenv subscription_name STANDBY_SUBSCRIPTION_NAME
\getenv slot_name STANDBY_SLOT_NAME
\getenv managed_replication_dsn MANAGED_REPLICATION_DSN
\getenv copy_data STANDBY_COPY_DATA

SELECT :'activation_approved' = 'YES' AS activation_is_approved,
       length(:'managed_replication_dsn') > 0 AS dsn_is_present,
       :'copy_data' IN ('true', 'false') AS copy_data_is_valid
\gset
\if :activation_is_approved
\else
  \echo 'Refusing subscription creation: STANDBY_ACTIVATION_APPROVED must equal YES.'
  \quit 3
\endif
\if :dsn_is_present
\else
  \echo 'Refusing subscription creation: MANAGED_REPLICATION_DSN is empty.'
  \quit 3
\endif
\if :copy_data_is_valid
\else
  \echo 'Refusing subscription creation: STANDBY_COPY_DATA must equal true or false.'
  \quit 3
\endif

SELECT EXISTS (
  SELECT 1 FROM pg_subscription WHERE subname = :'subscription_name'
) AS subscription_exists
\gset
\if :subscription_exists
  \echo 'Refusing subscription creation: the named subscription already exists.'
  \quit 3
\endif

CREATE SUBSCRIPTION :"subscription_name"
  CONNECTION :'managed_replication_dsn'
  PUBLICATION :"publication_name"
  WITH (
    create_slot = true,
    enabled = true,
    copy_data = :copy_data,
    streaming = on,
    slot_name = :'slot_name'
  );
