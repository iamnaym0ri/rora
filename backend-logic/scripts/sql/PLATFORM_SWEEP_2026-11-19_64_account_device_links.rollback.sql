-- Release 2.2.19k (owner brief J1–J5), migration 64: device-linked accounts (rollback).
--
-- Removes exactly what 64 added: the three tables (push_installation_accounts, account_device_links,
-- account_devices) with their indexes, three triggers and the revision sequence, and the sixteen functions. Every
-- device credential, account link and push secondary binding is lost: each device is back to one account at a time,
-- and only the active account's pushes reach it (exactly the behaviour before 2.2.19k). The 2.2.19k API reads these fail-soft (GET /auth/accounts answers
-- 501, sign-ins do not link, the dispatcher sends what it sent before), but roll the API back first anyway. No other
-- table, row or grant changes.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m64r$ BEGIN
  IF to_regclass('public.account_device_links') IS NULL THEN RAISE EXCEPTION 'm64_rollback_precondition: migration 64 is not installed'; END IF;
END $m64r$;
DROP FUNCTION public.push_secondary_dispatchable_v1(bigint);
DROP FUNCTION public.push_binding_account_v1(uuid, bigint);
DROP FUNCTION public.push_installation_accounts_sync_v1(uuid, uuid, bigint);
DROP FUNCTION public.account_device_link_use_v1(uuid, uuid);
DROP FUNCTION public.account_device_revoke_account_v1(bigint, text, uuid);
DROP FUNCTION public.account_device_end_v1(uuid, bigint, text);
DROP FUNCTION public.account_device_link_revoke_v1(uuid, uuid, text);
DROP FUNCTION public.account_device_links_v1(uuid);
DROP FUNCTION public.account_device_link_v1(uuid, bigint, text, text);
DROP FUNCTION public.account_device_resolve_v1(text);
DROP FUNCTION public.account_device_issue_v1(text);
DROP TABLE public.push_installation_accounts;
DROP TABLE public.account_device_links;
DROP TABLE public.account_devices;
DROP FUNCTION public.account_device_prune_v1();
DROP FUNCTION public.account_device_retire_if_empty(uuid);
DROP FUNCTION public.account_device_link_gc();
DROP FUNCTION public.account_device_link_detach_push();
DROP FUNCTION public.account_device_link_guard();
DO $m64r$ BEGIN
  IF to_regclass('public.account_devices') IS NOT NULL OR to_regclass('public.account_device_links') IS NOT NULL
     OR to_regclass('public.push_installation_accounts') IS NOT NULL
     OR to_regclass('public.push_installation_accounts_revision_seq') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
                  AND proname IN ('account_device_issue_v1', 'account_device_resolve_v1', 'account_device_link_v1',
                                  'account_device_links_v1', 'account_device_link_revoke_v1', 'account_device_end_v1',
                                  'account_device_revoke_account_v1', 'account_device_link_use_v1',
                                  'push_installation_accounts_sync_v1', 'push_binding_account_v1', 'push_secondary_dispatchable_v1',
                                  'account_device_retire_if_empty', 'account_device_prune_v1', 'account_device_link_gc', 'account_device_link_detach_push',
                                  'account_device_link_guard'))
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal
                  AND tgname IN ('account_device_link_guard', 'account_device_link_detach', 'account_device_link_gc')) THEN
    RAISE EXCEPTION 'm64_rollback_postcondition: still installed';
  END IF;
  RAISE NOTICE 'm64_rollback_ok';
END $m64r$;
COMMIT;
