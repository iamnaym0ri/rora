\set ON_ERROR_STOP on
\getenv rollback_approved STANDBY_ROLLBACK_APPROVED
\getenv subscription_name STANDBY_SUBSCRIPTION_NAME

SELECT :'rollback_approved' = 'YES' AS rollback_is_approved
\gset
\if :rollback_is_approved
\else
  \echo 'Refusing subscription drop: STANDBY_ROLLBACK_APPROVED must equal YES.'
  \quit 3
\endif

SELECT EXISTS (
  SELECT 1 FROM pg_subscription WHERE subname = :'subscription_name'
) AS subscription_exists
\gset
\if :subscription_exists
  ALTER SUBSCRIPTION :"subscription_name" DISABLE;
  -- Detach first so PostgreSQL does not need source connectivity while the
  -- local object is removed. The managed slot is removed separately.
  ALTER SUBSCRIPTION :"subscription_name" SET (slot_name = NONE);
  DROP SUBSCRIPTION :"subscription_name";
\else
  \echo 'Subscription is already absent; no action required.'
\endif
