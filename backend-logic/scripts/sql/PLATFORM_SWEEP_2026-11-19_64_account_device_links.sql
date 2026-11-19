-- Release 2.2.19k (owner brief J1–J5, client contract S3), migration 64: device-linked accounts (forward).
--
-- Owner, 19 Nov 2026: "the account switch, exactly like instagram's … each row will be the pfp of the account then
-- the @username and when clicked it switches seamlessly to the other account", and on notifications "all accounts,
-- labelled". A device holds one httpOnly credential (cookie `rora_device`, 32 random bytes); the server keeps only
-- its SHA-256. Every account fully signed in on that device is LINKED to it; a switch moves the session to another
-- linked account without a password, after the API re-checks that account like a login. Always on (owner, 19 Nov).
--
-- What is kept, and when it goes (the privacy notice states this):
--   account_devices               one row per device credential: id, credential_hash (sha256 hex of the cookie,
--                                 unique), created_at, last_seen_at (moved on every read of the credential; the API
--                                 re-issues the cookie for 400 days on every read, so the two expire together). No
--                                 account column, no personal data beyond the hash. DELETED when it has no link row
--                                 left (account_device_link_gc), and in any case 400 days after last_seen_at
--                                 (account_device_prune_v1: run by the push dispatcher every 10 minutes, and by every
--                                 issue and resolve, 100 rows a call; a device past 400 days is never resolved,
--                                 whether or not it has been deleted yet).
--   account_device_links          one row per (device, account): id (the opaque accountKey the client sees),
--                                 device_id, user_id, linked_at, linked_via, last_used_at, security_stamp (the API's
--                                 hash of the account's password hash and two-factor state when linked: a later change
--                                 is detected at the switch), revoked_at, revoked_reason. DELETED when the account
--                                 signs out on that device (logout) or is removed from it, when it signs in there again
--                                 after a security revocation (the old row goes), with its device, and on account
--                                 erasure (user_id references rora(id) ON DELETE CASCADE; DELETION_MANIFEST: CASCADE).
--                                 A SECURITY revocation (password, two-factor, sessions, restriction, deletion request,
--                                 deactivation) marks the row instead, so the device lists the account as "sign in
--                                 again" until the person removes it or signs in to it there. A link made for an
--                                 account that no longer exists leaves no empty device behind.
--   push_installation_accounts    push SECONDARY bindings: when a device's active account registers its push
--                                 installation, every OTHER live link on that device is bound to the installation.
--                                 installation_id, user_id, link_id, attachment_revision (from a sequence, so a
--                                 revision is never reused), attached_at, detached_at, detached_reason. DELETED with
--                                 its link, its installation or its account (FK cascades; DELETION_MANIFEST: CASCADE);
--                                 DETACHED (revision moves) when its link is security-revoked or the sync finds it no
--                                 longer belongs.
-- Invariants held by the database for any writer: at most one live link per (device, account) (partial unique
-- index), at most 5 live links per device (account_device_link_guard: the device's advisory lock, the migration 61
-- pattern; READ COMMITTED only), a revoked link is never revived, a link's device, account and key never change.
-- Functions (SECURITY DEFINER, service_role EXECUTE only; every write goes through them):
--   account_device_issue_v1, account_device_resolve_v1        the credential (both prune devices past 400 days)
--   account_device_prune_v1                                   delete devices unseen for 400 days (the dispatcher's timer)
--   account_device_link_v1                                    link (or refresh) an account on a device; DEVICE_FULL at 5
--   account_device_links_v1                                   the device's rows, one per account
--   account_device_link_revoke_v1, account_device_end_v1      end one account on a device: `removed` / `logout` delete
--                                                             its rows; a security reason marks its live link
--   account_device_revoke_account_v1                          mark an account's live links on every device (optionally
--                                                             keeping one)
--   account_device_link_use_v1                                refresh the last use of a live link
--   push_installation_accounts_sync_v1                        bind the device's other live links to an installation
--   push_binding_account_v1, push_secondary_dispatchable_v1   the dispatcher's reads
-- Grants: RLS on, no policy, on all three tables. service_role holds SELECT only on the tables and EXECUTE on the
-- functions above; anon/authenticated/PUBLIC hold nothing (tables, functions, the revision sequence). The trigger and
-- internal functions are callable by nobody.
-- No existing table, column, row, index or grant changes. No trigger is added to an existing table.
-- Verify: PLATFORM_SWEEP_2026-11-19_64_account_device_links.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-19_64_account_device_links.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m64$ BEGIN
  IF to_regclass('public.account_devices') IS NOT NULL OR to_regclass('public.account_device_links') IS NOT NULL
     OR to_regclass('public.push_installation_accounts') IS NOT NULL
     OR to_regclass('public.push_installation_accounts_revision_seq') IS NOT NULL THEN
    RAISE EXCEPTION 'm64_precondition: a migration 64 table exists';
  END IF;
  IF to_regprocedure('public.account_device_issue_v1(text)') IS NOT NULL
     OR to_regprocedure('public.account_device_link_v1(uuid,bigint,text,text)') IS NOT NULL
     OR to_regprocedure('public.account_device_link_guard()') IS NOT NULL
     OR to_regprocedure('public.account_device_prune_v1()') IS NOT NULL
     OR to_regprocedure('public.push_installation_accounts_sync_v1(uuid,uuid,bigint)') IS NOT NULL THEN
    RAISE EXCEPTION 'm64_precondition: a migration 64 function exists';
  END IF;
  IF to_regclass('public.rora') IS NULL OR to_regclass('public.push_installations') IS NULL THEN
    RAISE EXCEPTION 'm64_precondition: rora or push_installations is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.push_installations'::regclass AND contype IN ('u', 'p')
                   AND conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = 'public.push_installations'::regclass AND attname = 'installation_id')]::int2[]) THEN
    RAISE EXCEPTION 'm64_precondition: push_installations is not unique on installation_id';
  END IF;
END $m64$;

CREATE TABLE public.account_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  credential_hash text NOT NULL CONSTRAINT account_devices_credential_hash_shape CHECK (credential_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_devices_credential_hash_key UNIQUE (credential_hash)
);
COMMENT ON TABLE public.account_devices IS
  'Release 2.2.19k S3: one device credential (the rora_device cookie), stored only as its SHA-256. Deleted with its last link, and 400 days after last_seen_at. Written only by the account_device_* functions.';
CREATE INDEX account_devices_last_seen ON public.account_devices (last_seen_at);

CREATE TABLE public.account_device_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.account_devices(id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  linked_at timestamptz NOT NULL DEFAULT now(),
  linked_via text NOT NULL CONSTRAINT account_device_links_via CHECK (linked_via IN ('login', '2fa', 'oauth', 'signup', 'handoff', 'session')),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  security_stamp text NOT NULL CONSTRAINT account_device_links_stamp_shape CHECK (security_stamp ~ '^[0-9a-f]{64}$'),
  revoked_at timestamptz,
  -- Only security revocations are stored: a logout or a removal deletes the row.
  revoked_reason text CONSTRAINT account_device_links_reason CHECK (revoked_reason IN (
    'security_changed', 'password_changed', 'password_reset', 'two_factor_changed',
    'sessions_revoked', 'session_revoked', 'account_restricted', 'deletion_requested', 'deactivated')),
  CONSTRAINT account_device_links_revocation_shape CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
);
COMMENT ON TABLE public.account_device_links IS
  'Release 2.2.19k S3: an account fully signed in on a device (id = the opaque accountKey). At most one live link per (device, account) and 5 per device. Deleted on logout or removal on that device; security revocations are marked. Written only by the account_device_* functions.';
CREATE UNIQUE INDEX account_device_links_one_live ON public.account_device_links (device_id, user_id) WHERE revoked_at IS NULL;
CREATE INDEX account_device_links_device ON public.account_device_links (device_id);
CREATE INDEX account_device_links_user_live ON public.account_device_links (user_id) WHERE revoked_at IS NULL;

CREATE TABLE public.push_installation_accounts (
  installation_id uuid NOT NULL REFERENCES public.push_installations(installation_id) ON DELETE CASCADE,
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  link_id uuid NOT NULL REFERENCES public.account_device_links(id) ON DELETE CASCADE,
  attachment_revision bigint NOT NULL CONSTRAINT push_installation_accounts_revision CHECK (attachment_revision >= 1),
  attached_at timestamptz,
  detached_at timestamptz,
  detached_reason text,
  PRIMARY KEY (installation_id, user_id),
  CONSTRAINT push_installation_accounts_shape CHECK (
    (attached_at IS NULL) = (detached_at IS NOT NULL) AND (detached_at IS NULL) = (detached_reason IS NULL))
);
COMMENT ON TABLE public.push_installation_accounts IS
  'Release 2.2.19k S3: a push SECONDARY binding: a linked, non-active account on the device receives its pushes through the installation. Revisions come from a sequence and are never reused. Deleted with its link, installation or account.';
-- Every attach and detach takes the next value, so a revision is never reused, even after the row was deleted and
-- made again: a delivery queued under an earlier binding can never match a later one.
CREATE SEQUENCE public.push_installation_accounts_revision_seq AS bigint OWNED BY public.push_installation_accounts.attachment_revision;
ALTER TABLE public.push_installation_accounts ALTER COLUMN attachment_revision SET DEFAULT nextval('public.push_installation_accounts_revision_seq');
CREATE INDEX push_installation_accounts_live_user ON public.push_installation_accounts (user_id) WHERE attached_at IS NOT NULL;
CREATE INDEX push_installation_accounts_link ON public.push_installation_accounts (link_id);

ALTER TABLE public.account_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_device_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_installation_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_devices, public.account_device_links, public.push_installation_accounts FROM PUBLIC;
REVOKE ALL ON TABLE public.account_devices, public.account_device_links, public.push_installation_accounts FROM anon, authenticated, service_role;
GRANT SELECT ON TABLE public.account_devices, public.account_device_links, public.push_installation_accounts TO service_role;
REVOKE ALL ON SEQUENCE public.push_installation_accounts_revision_seq FROM PUBLIC, anon, authenticated, service_role;

-- The invariants, for every writer. Lock order everywhere: the device's advisory lock, then rows.
CREATE FUNCTION public.account_device_link_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  others integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.device_id IS DISTINCT FROM OLD.device_id OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.linked_at IS DISTINCT FROM OLD.linked_at THEN
      RAISE EXCEPTION 'account_device_link_immutable' USING ERRCODE = 'P0001';
    END IF;
    IF OLD.revoked_at IS NOT NULL AND (NEW.revoked_at IS NULL OR NEW.revoked_at IS DISTINCT FROM OLD.revoked_at
       OR NEW.revoked_reason IS DISTINCT FROM OLD.revoked_reason OR NEW.security_stamp IS DISTINCT FROM OLD.security_stamp) THEN
      RAISE EXCEPTION 'account_device_link_revoked' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  -- INSERT. A revoked row may be written as such; a live one counts against the device.
  IF NEW.revoked_at IS NOT NULL THEN RETURN NEW; END IF;
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'account_device_link_requires_read_committed' USING ERRCODE = 'P0001';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || NEW.device_id::text, 0));
  SELECT count(*) INTO others FROM public.account_device_links l
   WHERE l.device_id = NEW.device_id AND l.revoked_at IS NULL AND l.id <> NEW.id;
  IF others >= 5 THEN RAISE EXCEPTION 'account_device_link_cap' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER account_device_link_guard
  BEFORE INSERT OR UPDATE ON public.account_device_links
  FOR EACH ROW EXECUTE FUNCTION public.account_device_link_guard();

-- A security-revoked link stops its push secondary bindings in the same transaction. SECURITY DEFINER: the roles
-- that revoke links hold no privilege on the bindings. (A deleted link deletes them by cascade.)
CREATE FUNCTION public.account_device_link_detach_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  UPDATE public.push_installation_accounts b
     SET attached_at = NULL, detached_at = now(), detached_reason = 'link_revoked',
         attachment_revision = nextval('public.push_installation_accounts_revision_seq')
   WHERE b.link_id = NEW.id AND b.attached_at IS NOT NULL;
  RETURN NULL;
END $function$;
CREATE TRIGGER account_device_link_detach
  AFTER UPDATE OF revoked_at ON public.account_device_links
  FOR EACH ROW WHEN (OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL)
  EXECUTE FUNCTION public.account_device_link_detach_push();

-- A device keeps no row once it has no link rows (a logout or removal of its last account, an erased account).
CREATE FUNCTION public.account_device_link_gc()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  DELETE FROM public.account_devices d
   WHERE d.id = OLD.device_id
     AND NOT EXISTS (SELECT 1 FROM public.account_device_links l WHERE l.device_id = OLD.device_id);
  RETURN NULL;
END $function$;
CREATE TRIGGER account_device_link_gc
  AFTER DELETE ON public.account_device_links
  FOR EACH ROW EXECUTE FUNCTION public.account_device_link_gc();

-- Delete the device when it has no link row; answers whether the device row is gone (the caller clears its cookie).
CREATE FUNCTION public.account_device_retire_if_empty(p_device uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
BEGIN
  DELETE FROM public.account_devices d
   WHERE d.id = p_device AND NOT EXISTS (SELECT 1 FROM public.account_device_links l WHERE l.device_id = p_device);
  RETURN NOT EXISTS (SELECT 1 FROM public.account_devices d WHERE d.id = p_device);
END $function$;

-- Devices not seen for 400 days (the cookie's lifetime: no browser can still present one) are deleted with their links
-- and bindings, at most 100 per call, skipping any a concurrent call holds. Answers how many went. Called by the push
-- dispatcher on a timer (so it runs whatever the device traffic), and by every issue and resolve.
CREATE FUNCTION public.account_device_prune_v1()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  n integer;
BEGIN
  DELETE FROM public.account_devices d
   WHERE d.id IN (SELECT x.id FROM public.account_devices x
                   WHERE x.last_seen_at < now() - interval '400 days'
                   ORDER BY x.last_seen_at LIMIT 100 FOR UPDATE SKIP LOCKED);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $function$;

CREATE FUNCTION public.account_device_issue_v1(p_credential_hash text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  new_id uuid;
BEGIN
  IF p_credential_hash IS NULL OR p_credential_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM public.account_device_prune_v1();
  INSERT INTO public.account_devices (credential_hash) VALUES (p_credential_hash) RETURNING id INTO new_id;
  RETURN new_id;
END $function$;

-- The device a credential names, if it was seen within 400 days; its last_seen_at moves to now.
CREATE FUNCTION public.account_device_resolve_v1(p_credential_hash text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  found_id uuid;
BEGIN
  IF p_credential_hash IS NULL OR p_credential_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  PERFORM public.account_device_prune_v1();
  UPDATE public.account_devices d SET last_seen_at = now()
   WHERE d.credential_hash = p_credential_hash AND d.last_seen_at >= now() - interval '400 days'
  RETURNING d.id INTO found_id;
  RETURN found_id;
END $function$;

-- Link (or refresh) an account on a device after a full sign-in. A live link keeps its key; its stamp is the
-- fresh sign-in's. A 6th live link is DEVICE_FULL (nothing written): the sign-in itself still stands. An earlier
-- security-revoked row for this account on this device is deleted when the new link is made.
CREATE FUNCTION public.account_device_link_v1(p_device uuid, p_user bigint, p_via text, p_stamp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  live_id uuid;
  n integer;
BEGIN
  IF p_device IS NULL OR p_user IS NULL OR p_stamp IS NULL OR p_stamp !~ '^[0-9a-f]{64}$'
     OR p_via IS NULL OR p_via NOT IN ('login', '2fa', 'oauth', 'signup', 'handoff', 'session') THEN
    RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || p_device::text, 0));
  IF NOT EXISTS (SELECT 1 FROM public.account_devices d WHERE d.id = p_device) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'DEVICE_UNKNOWN');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rora r WHERE r.id = p_user) THEN
    -- A device issued for this sign-in and holding nothing is not kept.
    PERFORM public.account_device_retire_if_empty(p_device);
    RETURN jsonb_build_object('ok', false, 'code', 'ACCOUNT_UNKNOWN');
  END IF;
  UPDATE public.account_device_links l SET security_stamp = p_stamp, last_used_at = now()
   WHERE l.device_id = p_device AND l.user_id = p_user AND l.revoked_at IS NULL
  RETURNING l.id INTO live_id;
  IF live_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'link_id', live_id, 'created', false);
  END IF;
  SELECT count(*) INTO n FROM public.account_device_links l WHERE l.device_id = p_device AND l.revoked_at IS NULL;
  IF n >= 5 THEN RETURN jsonb_build_object('ok', false, 'code', 'DEVICE_FULL'); END IF;
  -- Inserted before the old rows go, so the device is never left without a link row (the gc trigger would delete it).
  INSERT INTO public.account_device_links (device_id, user_id, linked_via, security_stamp)
  VALUES (p_device, p_user, p_via, p_stamp) RETURNING id INTO live_id;
  DELETE FROM public.account_device_links l
   WHERE l.device_id = p_device AND l.user_id = p_user AND l.revoked_at IS NOT NULL;
  UPDATE public.account_devices d SET last_seen_at = now() WHERE d.id = p_device;
  RETURN jsonb_build_object('ok', true, 'link_id', live_id, 'created', true);
END $function$;

-- The device's rows, one per account: the live link, else its security-revoked row (shown "sign in again").
CREATE FUNCTION public.account_device_links_v1(p_device uuid)
 RETURNS TABLE(link_id uuid, user_id bigint, linked_at timestamptz, last_used_at timestamptz, security_stamp text,
               revoked_at timestamptz, revoked_reason text)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT DISTINCT ON (l.user_id) l.id, l.user_id, l.linked_at, l.last_used_at, l.security_stamp, l.revoked_at, l.revoked_reason
    FROM public.account_device_links l
   WHERE l.device_id = p_device
   ORDER BY l.user_id, (l.revoked_at IS NULL) DESC, l.linked_at DESC
$function$;

-- End one account on this device, named by its key: `removed` (the person removed it) DELETES every row of that
-- account on this device; a security reason (the switch found the stamp changed) marks its live link. Answers
-- {ok, user_id, revoked, device_revoked} (device_revoked: the device row is gone), or {ok:false, code:'NOT_ON_DEVICE'}.
CREATE FUNCTION public.account_device_link_revoke_v1(p_device uuid, p_link uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  row_now record;
  n integer := 0;
BEGIN
  IF p_device IS NULL OR p_link IS NULL OR p_reason IS NULL OR p_reason = 'logout' THEN
    RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || p_device::text, 0));
  SELECT l.id, l.user_id, l.revoked_at INTO row_now
    FROM public.account_device_links l WHERE l.id = p_link AND l.device_id = p_device FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'NOT_ON_DEVICE'); END IF;
  IF p_reason = 'removed' THEN
    DELETE FROM public.account_device_links l WHERE l.device_id = p_device AND l.user_id = row_now.user_id;
    GET DIAGNOSTICS n = ROW_COUNT;
  ELSIF row_now.revoked_at IS NULL THEN
    UPDATE public.account_device_links l SET revoked_at = now(), revoked_reason = p_reason WHERE l.id = p_link;
    GET DIAGNOSTICS n = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('ok', true, 'user_id', row_now.user_id, 'revoked', n > 0,
                            'device_revoked', public.account_device_retire_if_empty(p_device));
END $function$;

-- End one account on this device, named by the account: `logout` DELETES every row of that account on this device;
-- a security reason (a revoked session's device) marks its live link. Answers {ok, revoked, device_revoked}.
CREATE FUNCTION public.account_device_end_v1(p_device uuid, p_user bigint, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  n integer;
BEGIN
  IF p_device IS NULL OR p_user IS NULL OR p_reason IS NULL OR p_reason = 'removed' THEN
    RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || p_device::text, 0));
  IF p_reason = 'logout' THEN
    DELETE FROM public.account_device_links l WHERE l.device_id = p_device AND l.user_id = p_user;
  ELSE
    UPDATE public.account_device_links l SET revoked_at = now(), revoked_reason = p_reason
     WHERE l.device_id = p_device AND l.user_id = p_user AND l.revoked_at IS NULL;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'revoked', n > 0, 'device_revoked', public.account_device_retire_if_empty(p_device));
END $function$;

-- Mark an account's live links on every device, except `p_keep_device` ("log out of all" keeps the device the owner
-- acts from; a password or two-factor change keeps none). Devices are locked in id order. Answers how many were marked.
CREATE FUNCTION public.account_device_revoke_account_v1(p_user bigint, p_reason text, p_keep_device uuid DEFAULT NULL)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  dev uuid;
  n integer;
  total integer := 0;
BEGIN
  IF p_user IS NULL OR p_reason IS NULL OR p_reason IN ('logout', 'removed') THEN
    RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023';
  END IF;
  FOR dev IN SELECT DISTINCT l.device_id FROM public.account_device_links l
              WHERE l.user_id = p_user AND l.revoked_at IS NULL AND l.device_id IS DISTINCT FROM p_keep_device
              ORDER BY l.device_id LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || dev::text, 0));
    UPDATE public.account_device_links l SET revoked_at = now(), revoked_reason = p_reason
     WHERE l.device_id = dev AND l.user_id = p_user AND l.revoked_at IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    total := total + n;
  END LOOP;
  RETURN total;
END $function$;

CREATE FUNCTION public.account_device_link_use_v1(p_device uuid, p_link uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  n integer;
BEGIN
  UPDATE public.account_device_links l SET last_used_at = now()
   WHERE l.id = p_link AND l.device_id = p_device AND l.revoked_at IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  UPDATE public.account_devices d SET last_seen_at = now() WHERE d.id = p_device;
  RETURN n > 0;
END $function$;

-- Push: after a confirmed registration of the installation by `p_user` (its attached account) on `p_device`, every
-- OTHER live link of the device is bound to the installation (a new binding, or re-attached with a new revision when
-- it was detached or its link changed), and every live binding that is the attached account itself or whose link is
-- not a live link of this device is detached. NULL device: every binding is detached (nothing on the request vouches
-- for them). A one-account device has nothing to bind and changes nothing.
CREATE FUNCTION public.push_installation_accounts_sync_v1(p_installation uuid, p_device uuid, p_user bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  inst record;
  dev uuid := p_device;
  l record;
  n integer;
  attached integer := 0;
  detached integer := 0;
BEGIN
  IF p_installation IS NULL OR p_user IS NULL THEN RAISE EXCEPTION 'account_device_arguments' USING ERRCODE = '22023'; END IF;
  IF dev IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('account-device-links:' || dev::text, 0));
    IF NOT EXISTS (SELECT 1 FROM public.account_devices d WHERE d.id = dev) THEN dev := NULL; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('push-installation-accounts:' || p_installation::text, 0));
  SELECT i.installation_id, i.user_id, i.disabled_at INTO inst
    FROM public.push_installations i WHERE i.installation_id = p_installation;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'INSTALLATION_UNKNOWN'); END IF;
  -- Only the installation's own attached account speaks for it; a registration whose binding has moved on writes nothing.
  IF inst.user_id IS DISTINCT FROM p_user OR inst.disabled_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_ATTACHED');
  END IF;
  IF dev IS NOT NULL THEN
    FOR l IN SELECT k.id, k.user_id FROM public.account_device_links k
              WHERE k.device_id = dev AND k.revoked_at IS NULL AND k.user_id <> p_user ORDER BY k.user_id LOOP
      INSERT INTO public.push_installation_accounts AS b (installation_id, user_id, link_id, attached_at)
      VALUES (p_installation, l.user_id, l.id, now())
      ON CONFLICT (installation_id, user_id) DO UPDATE
        SET link_id = EXCLUDED.link_id, attachment_revision = nextval('public.push_installation_accounts_revision_seq'),
            attached_at = now(), detached_at = NULL, detached_reason = NULL
        WHERE b.attached_at IS NULL OR b.link_id IS DISTINCT FROM EXCLUDED.link_id;
      GET DIAGNOSTICS n = ROW_COUNT;
      attached := attached + n;
    END LOOP;
  END IF;
  UPDATE public.push_installation_accounts b
     SET attached_at = NULL, detached_at = now(),
         detached_reason = CASE WHEN b.user_id = p_user THEN 'now_active' ELSE 'not_on_device' END,
         attachment_revision = nextval('public.push_installation_accounts_revision_seq')
   WHERE b.installation_id = p_installation AND b.attached_at IS NOT NULL
     AND (b.user_id = p_user OR dev IS NULL
          OR NOT EXISTS (SELECT 1 FROM public.account_device_links k
                          WHERE k.id = b.link_id AND k.device_id = dev AND k.revoked_at IS NULL));
  GET DIAGNOSTICS n = ROW_COUNT;
  detached := detached + n;
  RETURN jsonb_build_object('ok', true, 'attached', attached, 'detached', detached);
END $function$;

-- The dispatcher: which binding of `p_user` this installation carries, for a delivery or a payload label.
--   'secondary': a live secondary binding (its link live), with its own revision and link key;
--   'primary':   `p_user` is the installation's attached account AND the installation carries at least one live
--                secondary binding (a multi-account device): the attached account's own live link on that device;
--   no row:      a one-account device (exactly as before 2.2.19k).
CREATE FUNCTION public.push_binding_account_v1(p_installation uuid, p_user bigint)
 RETURNS TABLE(binding text, link_id uuid, username text, attachment_revision bigint)
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  dev uuid;
BEGIN
  RETURN QUERY
    SELECT 'secondary'::text, b.link_id, r.username::text, b.attachment_revision
      FROM public.push_installation_accounts b
      JOIN public.account_device_links k ON k.id = b.link_id AND k.revoked_at IS NULL
      JOIN public.rora r ON r.id = b.user_id
     WHERE b.installation_id = p_installation AND b.user_id = p_user AND b.attached_at IS NOT NULL;
  IF FOUND THEN RETURN; END IF;
  SELECT k.device_id INTO dev
    FROM public.push_installation_accounts b
    JOIN public.account_device_links k ON k.id = b.link_id AND k.revoked_at IS NULL
    JOIN public.push_installations i ON i.installation_id = b.installation_id AND i.user_id = p_user
   WHERE b.installation_id = p_installation AND b.attached_at IS NOT NULL
   LIMIT 1;
  IF dev IS NULL THEN RETURN; END IF;
  RETURN QUERY
    SELECT 'primary'::text, k.id, r.username::text, NULL::bigint
      FROM public.account_device_links k JOIN public.rora r ON r.id = k.user_id
     WHERE k.device_id = dev AND k.user_id = p_user AND k.revoked_at IS NULL;
END $function$;

-- The dispatcher's enqueue: every live secondary binding of `p_user` on a sendable installation that is not the
-- account's own primary binding (that one is listed by the ordinary read).
CREATE FUNCTION public.push_secondary_dispatchable_v1(p_user bigint)
 RETURNS TABLE(installation_id uuid, attachment_revision bigint, attached_at timestamptz)
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT b.installation_id, b.attachment_revision, b.attached_at
    FROM public.push_installation_accounts b
    JOIN public.account_device_links k ON k.id = b.link_id AND k.revoked_at IS NULL
    JOIN public.push_installations i ON i.installation_id = b.installation_id
   WHERE b.user_id = p_user AND b.attached_at IS NOT NULL
     AND i.notifications_enabled AND i.disabled_at IS NULL AND i.expires_at > now()
     AND i.user_id IS DISTINCT FROM p_user
   ORDER BY b.installation_id
$function$;

DO $m64$
DECLARE
  fn text;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.account_device_issue_v1(text)', 'public.account_device_resolve_v1(text)',
    'public.account_device_link_v1(uuid,bigint,text,text)', 'public.account_device_links_v1(uuid)',
    'public.account_device_link_revoke_v1(uuid,uuid,text)', 'public.account_device_end_v1(uuid,bigint,text)',
    'public.account_device_revoke_account_v1(bigint,text,uuid)', 'public.account_device_prune_v1()',
    'public.account_device_link_use_v1(uuid,uuid)', 'public.push_installation_accounts_sync_v1(uuid,uuid,bigint)',
    'public.push_binding_account_v1(uuid,bigint)', 'public.push_secondary_dispatchable_v1(bigint)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.account_device_link_guard()', 'public.account_device_link_detach_push()',
    'public.account_device_link_gc()', 'public.account_device_retire_if_empty(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', fn);
  END LOOP;
END $m64$;

DO $m64$
DECLARE
  t text;
  fn text;
  priv text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.account_devices', 'public.account_device_links', 'public.push_installation_accounts'] LOOP
    IF to_regclass(t) IS NULL THEN RAISE EXCEPTION 'm64_postcondition: % missing', t; END IF;
    IF (SELECT relrowsecurity FROM pg_class WHERE oid = t::regclass) IS NOT TRUE THEN RAISE EXCEPTION 'm64_postcondition: RLS is off on %', t; END IF;
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = split_part(t, '.', 2)) THEN
      RAISE EXCEPTION 'm64_postcondition: % has a policy', t;
    END IF;
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] LOOP
      IF has_table_privilege('anon', t, priv) OR has_table_privilege('authenticated', t, priv)
         OR has_table_privilege('service_role', t, priv) IS DISTINCT FROM (priv = 'SELECT') THEN
        RAISE EXCEPTION 'm64_postcondition: % grants (%)', t, priv;
      END IF;
    END LOOP;
  END LOOP;
  FOREACH priv IN ARRAY ARRAY['USAGE', 'SELECT', 'UPDATE'] LOOP
    IF has_sequence_privilege('anon', 'public.push_installation_accounts_revision_seq', priv)
       OR has_sequence_privilege('authenticated', 'public.push_installation_accounts_revision_seq', priv)
       OR has_sequence_privilege('service_role', 'public.push_installation_accounts_revision_seq', priv) THEN
      RAISE EXCEPTION 'm64_postcondition: revision sequence grants (%)', priv;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY[
    'public.account_device_issue_v1(text)', 'public.account_device_resolve_v1(text)',
    'public.account_device_link_v1(uuid,bigint,text,text)', 'public.account_device_links_v1(uuid)',
    'public.account_device_link_revoke_v1(uuid,uuid,text)', 'public.account_device_end_v1(uuid,bigint,text)',
    'public.account_device_revoke_account_v1(bigint,text,uuid)', 'public.account_device_prune_v1()',
    'public.account_device_link_use_v1(uuid,uuid)', 'public.push_installation_accounts_sync_v1(uuid,uuid,bigint)',
    'public.push_binding_account_v1(uuid,bigint)', 'public.push_secondary_dispatchable_v1(bigint)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR NOT has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'm64_postcondition: % grants', fn;
    END IF;
  END LOOP;
  FOREACH fn IN ARRAY ARRAY['public.account_device_link_guard()', 'public.account_device_link_detach_push()',
    'public.account_device_link_gc()', 'public.account_device_retire_if_empty(uuid)'] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE') OR has_function_privilege('authenticated', fn, 'EXECUTE')
       OR has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'm64_postcondition: % is callable', fn;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal
        AND tgname IN ('account_device_link_guard', 'account_device_link_detach', 'account_device_link_gc')
        AND tgrelid = 'public.account_device_links'::regclass) <> 3 THEN
    RAISE EXCEPTION 'm64_postcondition: triggers';
  END IF;
  RAISE NOTICE 'm64_ok';
END $m64$;
COMMIT;
