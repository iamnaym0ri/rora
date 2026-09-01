\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on

SELECT json_build_object(
  'serverVersionNum', current_setting('server_version_num')::integer,
  'subscriptionExists', EXISTS (
    SELECT 1 FROM pg_subscription WHERE subname = :'subscription_name'
  ),
  'subscriptionEnabled', COALESCE((
    SELECT subenabled FROM pg_subscription WHERE subname = :'subscription_name'
  ), false),
  'workerStatus', (
    SELECT status FROM pg_stat_subscription WHERE subname = :'subscription_name'
  ),
  'receivedLsn', (
    SELECT received_lsn::text FROM pg_stat_subscription WHERE subname = :'subscription_name'
  ),
  'latestEndLsn', (
    SELECT latest_end_lsn::text FROM pg_stat_subscription WHERE subname = :'subscription_name'
  ),
  'lastMessageReceiptTime', (
    SELECT last_msg_receipt_time FROM pg_stat_subscription WHERE subname = :'subscription_name'
  ),
  'messageReceiptAgeSeconds', (
    SELECT GREATEST(0, EXTRACT(EPOCH FROM clock_timestamp() - last_msg_receipt_time))::bigint
    FROM pg_stat_subscription WHERE subname = :'subscription_name'
  )
)::text;
