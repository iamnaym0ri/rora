-- Release 2.2.19k, migration 64 verify, as the API's runtime identity (service_role), in a transaction that is rolled
-- back. Expect NOTICE migration_64_verify_ok. Nothing persists: it issues a synthetic device credential, links one
-- live account (the lowest rora id), refreshes it, lists it, refuses a direct write, security-revokes and re-links it
-- (the revoked row goes), binds a second live account (when there is one) to a synthetic push installation as a
-- secondary binding, reads the dispatcher's views, sees a logout delete that account's rows and its binding, and sees
-- a removal of the last account delete the device. Up to six live accounts prove the cap of 5. Without any account
-- it checks the catalog and the refusals only. (The 400-day prune needs rows older than the runtime role can write;
-- it is proved in tests/release2219kAccountDevices.pgproof.mjs.)
BEGIN;
SET LOCAL ROLE service_role;
DO $m64v$
DECLARE
  dev uuid;
  other_dev uuid;
  a bigint;
  b bigint;
  ids bigint[];
  r jsonb;
  link_a uuid;
  link_b uuid;
  refused boolean;
  inst uuid := gen_random_uuid();
  stamp text := repeat('a', 64);
  rev bigint;
  i integer;
BEGIN
  IF to_regclass('public.account_device_links') IS NULL THEN RAISE EXCEPTION 'migration_64_verify: no links table'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
               AND tablename IN ('account_devices', 'account_device_links', 'push_installation_accounts')) THEN
    RAISE EXCEPTION 'migration_64_verify: a policy exists';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.account_device_links'::regclass AND contype = 'f'
                   AND confrelid = 'public.rora'::regclass AND confdeltype = 'c') THEN
    RAISE EXCEPTION 'migration_64_verify: links do not cascade from rora';
  END IF;
  -- The runtime role cannot write around the functions.
  refused := false;
  BEGIN INSERT INTO public.account_devices (credential_hash) VALUES (repeat('0', 64)); EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_64_verify: service_role wrote a device directly'; END IF;
  refused := false;
  BEGIN DELETE FROM public.account_device_links; EXCEPTION WHEN insufficient_privilege THEN refused := true; END;
  IF NOT refused THEN RAISE EXCEPTION 'migration_64_verify: service_role deleted links directly'; END IF;
  -- The prune runs as the runtime role (the push dispatcher's timer).
  IF public.account_device_prune_v1() IS NULL THEN RAISE EXCEPTION 'migration_64_verify: prune'; END IF;
  -- An unknown or malformed credential resolves to nothing.
  IF public.account_device_resolve_v1(repeat('f', 64)) IS NOT NULL OR public.account_device_resolve_v1('nope') IS NOT NULL THEN
    RAISE EXCEPTION 'migration_64_verify: an unknown credential resolved';
  END IF;

  dev := public.account_device_issue_v1(encode(sha256(gen_random_uuid()::text::bytea), 'hex'));
  IF dev IS NULL THEN RAISE EXCEPTION 'migration_64_verify: no device issued'; END IF;
  SELECT array_agg(x.id ORDER BY x.id) INTO ids FROM (SELECT id FROM public.rora ORDER BY id LIMIT 6) x;
  IF ids IS NULL THEN
    RETURN;
  END IF;
  a := ids[1];
  r := public.account_device_link_v1(dev, a, 'login', stamp);
  IF NOT (r->>'ok')::boolean OR NOT (r->>'created')::boolean THEN RAISE EXCEPTION 'migration_64_verify: link %', r; END IF;
  link_a := (r->>'link_id')::uuid;
  r := public.account_device_link_v1(dev, a, '2fa', repeat('b', 64));
  IF (r->>'link_id')::uuid IS DISTINCT FROM link_a OR (r->>'created')::boolean THEN RAISE EXCEPTION 'migration_64_verify: relink %', r; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_device_links_v1(dev) x WHERE x.link_id = link_a AND x.revoked_at IS NULL AND x.security_stamp = repeat('b', 64)) THEN
    RAISE EXCEPTION 'migration_64_verify: the link does not list';
  END IF;
  -- A security revocation is marked and listed; a new sign-in links again under a new key and the revoked row goes.
  r := public.account_device_link_revoke_v1(dev, link_a, 'security_changed');
  IF NOT (r->>'revoked')::boolean OR (r->>'device_revoked')::boolean THEN RAISE EXCEPTION 'migration_64_verify: revoke %', r; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.account_device_links_v1(dev) x WHERE x.link_id = link_a AND x.revoked_reason = 'security_changed') THEN
    RAISE EXCEPTION 'migration_64_verify: a security-revoked link is not listed';
  END IF;
  r := public.account_device_link_v1(dev, a, 'login', stamp);
  IF (r->>'link_id')::uuid = link_a THEN RAISE EXCEPTION 'migration_64_verify: a revoked key came back'; END IF;
  IF EXISTS (SELECT 1 FROM public.account_device_links WHERE id = link_a) THEN RAISE EXCEPTION 'migration_64_verify: the revoked row was kept'; END IF;
  link_a := (r->>'link_id')::uuid;
  IF (SELECT count(*) FROM public.account_device_links WHERE device_id = dev) <> 1 THEN RAISE EXCEPTION 'migration_64_verify: one row per account'; END IF;

  IF array_length(ids, 1) >= 2 THEN
    b := ids[2];
    link_b := (public.account_device_link_v1(dev, b, 'oauth', stamp)->>'link_id')::uuid;
    INSERT INTO public.push_installations (installation_id, platform, provider, app_namespace, environment, token_hash,
                                           token_sealed, user_id, attached_at, attachment_revision, expires_at)
    VALUES (inst, 'android', 'fcm', 'verify.m64', 'development', repeat('c', 32), 'sealed', a, now(), 3, now() + interval '1 day');
    r := public.push_installation_accounts_sync_v1(inst, dev, a);
    IF NOT (r->>'ok')::boolean OR (r->>'attached')::int <> 1 THEN RAISE EXCEPTION 'migration_64_verify: sync %', r; END IF;
    SELECT x.attachment_revision INTO rev FROM public.push_secondary_dispatchable_v1(b) x WHERE x.installation_id = inst;
    IF rev IS NULL THEN RAISE EXCEPTION 'migration_64_verify: the secondary binding is not dispatchable'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.push_binding_account_v1(inst, b) x WHERE x.binding = 'secondary' AND x.link_id = link_b AND x.attachment_revision = rev)
       OR NOT EXISTS (SELECT 1 FROM public.push_binding_account_v1(inst, a) x WHERE x.binding = 'primary' AND x.link_id = link_a) THEN
      RAISE EXCEPTION 'migration_64_verify: the dispatcher cannot label the bindings';
    END IF;
    -- The sync is idempotent; a sync by an account that is not attached writes nothing.
    IF (public.push_installation_accounts_sync_v1(inst, dev, a)->>'attached')::int <> 0
       OR (public.push_installation_accounts_sync_v1(inst, dev, b)->>'ok')::boolean THEN
      RAISE EXCEPTION 'migration_64_verify: sync is not idempotent or not owner-only';
    END IF;
    -- A security revocation detaches the binding with a new revision; a logout deletes the rows and the binding.
    r := public.account_device_end_v1(dev, b, 'session_revoked');
    IF NOT (r->>'revoked')::boolean THEN RAISE EXCEPTION 'migration_64_verify: session_revoked %', r; END IF;
    IF EXISTS (SELECT 1 FROM public.push_secondary_dispatchable_v1(b))
       OR (SELECT attachment_revision FROM public.push_installation_accounts WHERE installation_id = inst AND user_id = b) <= rev THEN
      RAISE EXCEPTION 'migration_64_verify: a revoked link kept its push binding';
    END IF;
    r := public.account_device_end_v1(dev, b, 'logout');
    IF NOT (r->>'revoked')::boolean OR (r->>'device_revoked')::boolean THEN RAISE EXCEPTION 'migration_64_verify: logout %', r; END IF;
    IF EXISTS (SELECT 1 FROM public.account_device_links WHERE device_id = dev AND user_id = b)
       OR EXISTS (SELECT 1 FROM public.push_installation_accounts WHERE installation_id = inst AND user_id = b) THEN
      RAISE EXCEPTION 'migration_64_verify: a logout kept rows';
    END IF;
  END IF;

  -- The cap: 5 live links on a device; the 6th is DEVICE_FULL and writes nothing.
  IF array_length(ids, 1) = 6 THEN
    other_dev := public.account_device_issue_v1(encode(sha256(gen_random_uuid()::text::bytea), 'hex'));
    FOR i IN 1..5 LOOP
      IF NOT (public.account_device_link_v1(other_dev, ids[i], 'login', stamp)->>'ok')::boolean THEN
        RAISE EXCEPTION 'migration_64_verify: link % of 5 refused', i;
      END IF;
    END LOOP;
    r := public.account_device_link_v1(other_dev, ids[6], 'login', stamp);
    IF r->>'code' IS DISTINCT FROM 'DEVICE_FULL' THEN RAISE EXCEPTION 'migration_64_verify: a 6th link %', r; END IF;
    IF (SELECT count(*) FROM public.account_device_links_v1(other_dev)) <> 5 THEN RAISE EXCEPTION 'migration_64_verify: the cap wrote'; END IF;
    -- An account's links are marked on every device but the one kept (the account may hold live links elsewhere too).
    i := public.account_device_revoke_account_v1(a, 'password_changed', other_dev);
    IF i < 1
       OR NOT EXISTS (SELECT 1 FROM public.account_device_links_v1(other_dev) x WHERE x.user_id = a AND x.revoked_at IS NULL)
       OR EXISTS (SELECT 1 FROM public.account_device_links_v1(dev) x WHERE x.user_id = a AND x.revoked_at IS NULL) THEN
      RAISE EXCEPTION 'migration_64_verify: revoke_account';
    END IF;
  END IF;

  -- Removing the last account of a device deletes the device.
  r := public.account_device_link_revoke_v1(dev, link_a, 'removed');
  IF NOT (r->>'device_revoked')::boolean OR EXISTS (SELECT 1 FROM public.account_devices WHERE id = dev) THEN
    RAISE EXCEPTION 'migration_64_verify: removing the last account kept the device %', r;
  END IF;
END $m64v$;
ROLLBACK;
DO $m64v$
DECLARE
  t text;
  fn text;
  priv text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.account_devices', 'public.account_device_links', 'public.push_installation_accounts'] LOOP
    IF (SELECT relrowsecurity FROM pg_class WHERE oid = t::regclass) IS NOT TRUE THEN RAISE EXCEPTION 'migration_64_verify: RLS off on %', t; END IF;
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
      IF has_table_privilege('anon', t, priv) OR has_table_privilege('authenticated', t, priv) THEN
        RAISE EXCEPTION 'migration_64_verify: a client role holds % on %', priv, t;
      END IF;
    END LOOP;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'public.account_device_issue_v1(text)', 'public.account_device_resolve_v1(text)',
    'public.account_device_link_v1(uuid,bigint,text,text)', 'public.account_device_links_v1(uuid)',
    'public.account_device_link_revoke_v1(uuid,uuid,text)', 'public.account_device_end_v1(uuid,bigint,text)',
    'public.account_device_revoke_account_v1(bigint,text,uuid)', 'public.account_device_prune_v1()',
    'public.account_device_link_use_v1(uuid,uuid)', 'public.push_installation_accounts_sync_v1(uuid,uuid,bigint)',
    'public.push_binding_account_v1(uuid,bigint)', 'public.push_secondary_dispatchable_v1(bigint)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'migration_64_verify: a client role can call %', fn;
    END IF;
  END LOOP;
  RAISE NOTICE 'migration_64_verify_ok';
END $m64v$;
