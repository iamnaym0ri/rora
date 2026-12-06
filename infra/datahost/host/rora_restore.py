#!/usr/bin/env python3
"""Rora data host: restore a recovery point and verify it (installer v2, #2968). Runs on the target as root.

Steps, each one subcommand (rora-host.sh runs them in order):
  fetch [--expect NAME]   newest off-site point -> /var/lib/rora-restore/points (ciphertext only)
  decrypt                 owner key (0600 file) -> verified plaintext point in a new 0700 directory
  census                  per-table row counts read from the dump's own data (independent of any database)
  configure IP            /opt/rora-data from the point's configuration plus the reviewed repository files
  restore-db              Postgres: roles, then the whole database with --create --exit-on-error
  verifiers               ALTER ROLE ... PASSWORD '<SCRAM verifier>' lines on stdin (old host -> here)
  restore-storage         every object through the Storage API (the destination assigns its own version)
  verify                  census, every object fetched byte-level, listeners; writes the receipt part
  cleanup                 shreds the decrypted point and the downloaded ciphertext

Output is counts, step names and constant codes. Never secrets, object keys, user data or row values.
"""
import argparse, datetime, hashlib, json, os, pathlib, re, shutil, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

DATA = pathlib.Path('/opt/rora-data')
WORK = pathlib.Path('/var/lib/rora-restore')
STATE = WORK / 'state.json'
RECOVERY_CONFIG = pathlib.Path('/etc/rora-recovery/config.json')
CERT = pathlib.Path('/etc/rora-recovery/recipient.crt')
OWNER_KEY = pathlib.Path('/root/rora-secrets/recovery.key')
KIT = pathlib.Path(__file__).resolve().parent.parent  # /opt/rora-install/datahost
POINT = re.compile(r'rora-recovery-(\d{8}T\d{6}Z)\.cms')
VERIFIER = re.compile(r'''ALTER ROLE "([a-z_][a-z0-9_]{0,62})" PASSWORD 'SCRAM-SHA-256\$[0-9]+:[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+';''')
GATEWAY = 'http://127.0.0.1:8000'
DB = os.environ.get('RORA_DB_CONTAINER', 'supabase-db')  # overridable only for a local rehearsal


class Stop(Exception):
    """A constant code; the only text that leaves a failed step."""


def say(step, **fields):
    print(json.dumps({'step': step, **fields}, default=str), flush=True)


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')


def state(**updates):
    current = json.loads(STATE.read_text()) if STATE.is_file() else {}
    current.update(updates)
    WORK.mkdir(mode=0o700, parents=True, exist_ok=True)
    STATE.write_text(json.dumps(current, indent=1, default=str))
    os.chmod(STATE, 0o600)
    return current


def run(args, code, **kwargs):
    try:
        return subprocess.run(args, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=kwargs.pop('timeout', 900), **kwargs).stdout
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
        raise Stop(code)


def psql(sql, code, database='postgres', timeout=900):
    out = run(['docker', 'exec', '-i', DB, 'psql', '-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-U', 'supabase_admin', '-d', database],
              code, input=sql.encode(), timeout=timeout)
    return out.decode()


def sha256(path):
    with open(path, 'rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def offhost():
    config = json.loads(RECOVERY_CONFIG.read_text())
    off = config.get('offhost') or {}
    remote = str(off.get('rcloneRemote', ''))
    if not re.fullmatch(r'[A-Za-z0-9_-]{1,64}:[A-Za-z0-9._/-]{0,200}', remote) or '..' in remote:
        raise Stop('offhost_remote_invalid')
    return ['rclone', '--config', str(off.get('rcloneConfig', '/etc/rora-recovery/rclone.conf')), '--retries', '3', '--low-level-retries', '3'], remote.rstrip('/')


def point_dir():
    current = state()
    if not current.get('pointDirectory'):
        raise Stop('decrypt_first')
    return pathlib.Path(current['pointDirectory'])


def env_value(name):
    for line in (DATA / 'supabase/.env').read_text().splitlines():
        if line.startswith(name + '='):
            return line.split('=', 1)[1].strip().strip('"\'')
    raise Stop('env_value_missing')


# ── fetch / decrypt / census ────────────────────────────────────────────────────────────────────────

def fetch(expect=None):
    base, remote = offhost()
    listing = json.loads(run(base + ['lsjson', '--files-only', remote + '/'], 'offhost_list_failed', timeout=180) or b'[]')
    points = sorted((item for item in listing if POINT.fullmatch(str(item.get('Name', '')))), key=lambda item: item['Name'])
    if not points:
        raise Stop('no_offhost_point')
    newest = points[-1]
    if expect and newest['Name'] != expect:
        raise Stop('newest_offhost_point_is_not_the_expected_one')
    target_dir = WORK / 'points'
    target_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = target_dir / newest['Name']
    started = time.time()
    if not (target.is_file() and target.stat().st_size == newest['Size']):
        run(base + ['copyto', remote + '/' + newest['Name'], str(target)], 'offhost_fetch_failed', timeout=1800)
    if target.stat().st_size != newest['Size']:
        raise Stop('offhost_fetch_size_mismatch')
    os.chmod(target, 0o600)
    digest = sha256(target)
    stamp = POINT.fullmatch(newest['Name']).group(1)
    state(point=newest['Name'], pointStamp=stamp, pointSha256=digest, pointBytes=newest['Size'], offhostPoints=len(points),
          fetchedAt=now(), fetchSeconds=round(time.time() - started, 1), pointFile=str(target), pointDirectory=None)
    say('fetch', point=newest['Name'], bytes=newest['Size'], sha256=digest, offhostPoints=len(points), seconds=round(time.time() - started, 1))


def decrypt():
    current = state()
    if not current.get('pointFile'):
        raise Stop('fetch_first')
    for path in (OWNER_KEY, CERT):
        if not path.is_file():
            raise Stop('missing_' + path.name.replace('.', '_'))
    if format(OWNER_KEY.stat().st_mode & 0o777, 'o') != '600' or OWNER_KEY.stat().st_uid != 0:
        raise Stop('owner_key_must_be_root_0600')
    shm = pathlib.Path('/dev/shm') / ('rora-key-%d' % os.getpid())
    target = WORK / ('point-' + current['pointStamp'])
    if target.exists():
        shutil.rmtree(target)
    started = time.time()
    try:
        # A key pasted from Windows arrives with CRLF line ends; normalise a tmpfs copy, never the owner's file.
        fd = os.open(shm, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'wb') as out:
            out.write(OWNER_KEY.read_bytes().replace(b'\r', b''))
        run(['python3', '/opt/rora-recovery/recovery-backup.py', '--decrypt', current['pointFile'], '--directory', str(target),
             '--certificate', str(CERT), '--key', str(shm)], 'decrypt_failed', timeout=900)
    finally:
        if shm.exists():
            subprocess.run(['shred', '-u', str(shm)], check=False)
    files = len(json.loads((target / 'hashes.json').read_text()))
    state(pointDirectory=str(target), decryptedAt=now(), decryptSeconds=round(time.time() - started, 1), hashedFiles=files)
    say('decrypt', hashesVerified=files, seconds=round(time.time() - started, 1))


def postgres_image():
    for line in (KIT / 'stack/images.lock').read_text().splitlines():
        parts = line.split()
        if len(parts) == 3 and parts[0] == 'supabase-db':
            return parts[1].split(':')[0] + '@' + parts[2]
    raise Stop('postgres_image_not_pinned')


def census():
    dump = point_dir() / 'database.dump'
    started = time.time()
    counts, table, rows = {}, None, 0
    with open(dump, 'rb') as source:
        proc = subprocess.Popen(['docker', 'run', '--rm', '-i', '--network', 'none', '--entrypoint', 'pg_restore', postgres_image(), '--data-only', '-f', '-'],
                                stdin=source, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        for line in proc.stdout:
            if table is None:
                if line.startswith(b'COPY ') and line.rstrip().endswith(b'FROM stdin;'):
                    table, rows = line[5:line.index(b' (') if b' (' in line else line.rindex(b' FROM')].decode(), 0
            elif line == b'\\.\n':
                counts[table] = counts.get(table, 0) + rows
                table = None
            else:
                rows += 1
        if proc.wait() != 0 or table is not None:
            raise Stop('census_read_failed')
    path = WORK / 'census.json'
    path.write_text(json.dumps(counts, sort_keys=True))
    os.chmod(path, 0o600)
    state(censusTables=len(counts), censusRows=sum(counts.values()), censusSeconds=round(time.time() - started, 1))
    say('census', tables=len(counts), rows=sum(counts.values()), seconds=round(time.time() - started, 1))


# ── configure / restore-db / verifiers ──────────────────────────────────────────────────────────────

def configure(tailnet_ip, operator):
    if not re.fullmatch(r'100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]{1,3}\.[0-9]{1,3}', tailnet_ip):
        raise Stop('tailnet_ipv4_required')
    source = point_dir() / 'configuration'
    supabase, dns = DATA / 'supabase', DATA / 'private-dns'
    for name in ('volumes/db/data', 'volumes/storage'):
        if (supabase / name).exists() and any((supabase / name).iterdir()):
            raise Stop('data_directory_not_empty_wipe_first')
    for directory in (supabase, dns):
        directory.mkdir(parents=True, exist_ok=True)
    # 1. The point's own configuration (secrets included) for everything it carries.
    for item in source.rglob('*'):
        if item.is_file():
            target = DATA / item.relative_to(source)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(item, target)
    # 2. The reviewed repository files the point does not carry (identical to the live host, 2026-12-06).
    stack = KIT.parent
    copies = {stack / 'supabase-bindings/docker-compose.rora-bindings.yml': supabase / 'docker-compose.rora-bindings.yml',
              stack / 'supabase-bindings/docker-compose.rora-ipv6.yml': supabase / 'docker-compose.rora-ipv6.yml',
              KIT / 'stack/volumes/functions/main/index.ts': supabase / 'volumes/functions/main/index.ts',
              KIT / 'stack/volumes/functions/hello/index.ts': supabase / 'volumes/functions/hello/index.ts',
              stack / 'private-dns/Corefile': dns / 'Corefile', stack / 'private-dns/docker-compose.yml': dns / 'docker-compose.yml'}
    for src, dst in copies.items():
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    (supabase / 'volumes/snippets').mkdir(parents=True, exist_ok=True)
    (supabase / '.supabase-version').write_text('ref=self-hosted/v0.8.0\n')
    zone = (stack / 'private-dns/db.data.rorasocial.com').read_text()
    (dns / 'db.data.rorasocial.com').write_text(re.sub(r'(IN\s+A\s+)100\.[0-9.]+', lambda m: m.group(1) + tailnet_ip, zone))
    # 3. This host's tailnet address: the only line of the point's .env that differs per host.
    env = (supabase / '.env').read_text().splitlines()
    if sum(line.startswith('RORA_TAILNET_IP=') for line in env) != 1:
        raise Stop('env_tailnet_ip_line_missing')
    (supabase / '.env').write_text('\n'.join('RORA_TAILNET_IP=' + tailnet_ip if line.startswith('RORA_TAILNET_IP=') else line for line in env) + '\n')
    run(['chown', '-R', operator + ':' + operator, str(DATA)], 'chown_failed')
    # 4. Modes as on the live host. The point keeps none and this script runs under umask 077, but the containers
    #    read these files as their own users: Postgres runs its mounted init SQL as uid 101. With 0600 the image's
    #    migrate.sh stopped at 98-webhooks.sql and none of its migrations ran (#2977). Files 0644, scripts 0755,
    #    directories 0755; only .env stays 0600. Data directories are never touched.
    written = [DATA / item.relative_to(source) for item in source.rglob('*') if item.is_file()] + list(copies.values()) \
        + [supabase / '.supabase-version', dns / 'db.data.rorasocial.com']
    directories = {DATA, supabase, dns, supabase / 'volumes/snippets'}
    for path in written:
        if path.name != '.env':
            os.chmod(path, 0o755 if path.suffix == '.sh' else 0o644)
        directories.update(parent for parent in path.parents if DATA in parent.parents)
    for directory in directories:
        os.chmod(directory, 0o755)
    os.chmod(supabase / '.env', 0o600)
    state(configuredAt=now(), tailnetIp=tailnet_ip)
    say('configure', files=sum(1 for p in source.rglob('*') if p.is_file()) + len(copies) + 1, tailnetIp=tailnet_ip)


def compose(*args, code, timeout=600):
    return run(['docker', 'compose', *args], code, cwd=str(DATA / 'supabase'), timeout=timeout)


def wait_healthy(container, seconds=300):
    deadline = time.time() + seconds
    while time.time() < deadline:
        out = subprocess.run(['docker', 'inspect', '-f', '{{.State.Health.Status}}', container], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode().strip()
        if out == 'healthy':
            return
        time.sleep(3)
    raise Stop('not_healthy_' + re.sub(r'[^a-z0-9]', '_', container))


def restore_db():
    point = point_dir()
    roles = (point / 'roles.sql').read_text()
    if re.search(r"\bPASSWORD\s+'", roles, re.I):
        raise Stop('roles_carry_passwords')
    started = time.time()
    compose('up', '-d', 'db', code='db_start_failed')
    wait_healthy('supabase-db')
    # The image's own init (init scripts, then its migrations) must have finished: a failed init leaves a half-made
    # cluster that the next start keeps ("Skipping initialization"), healthy but wrong.
    init_log = subprocess.run(['docker', 'logs', DB], stdout=subprocess.PIPE, stderr=subprocess.STDOUT).stdout.decode(errors='replace')
    if 'PostgreSQL init process complete' not in init_log or 'psql: error' in init_log:
        raise Stop('image_init_incomplete_see_docker_logs_supabase_db')
    restore_database(point, roles)
    tables = psql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema');", 'count_failed').strip()
    size = psql("SELECT pg_database_size('postgres');", 'count_failed').strip()
    state(dbRestoredAt=now(), dbRestoreSeconds=round(time.time() - started, 1), dbTables=int(tables), dbBytes=int(size))
    say('restore-db', ok=True, tables=int(tables), bytes=int(size), seconds=round(time.time() - started, 1))


def restore_database(point, roles):
    # The image's init has made the standard roles; the point's roles.sql adds the rest and every attribute and
    # membership. CREATE becomes create-if-missing; everything else must apply cleanly (ON_ERROR_STOP).
    safe = re.sub(r'^CREATE ROLE (\w+);', lambda m: "DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='%s') THEN CREATE ROLE %s; END IF; END $$;" % (m.group(1), m.group(1)), roles, flags=re.M)
    psql(safe, 'roles_apply_failed')
    # The database itself: replace the image's empty `postgres` with the point's, including the database's own
    # owner, ACL and settings (--create). Nothing is tolerated: --exit-on-error stops at the first error.
    psql('DROP DATABASE postgres WITH (FORCE);', 'drop_init_database_failed', database='template1')
    log = WORK / 'pg_restore.err'
    with open(point / 'database.dump', 'rb') as dump, open(log, 'wb') as errors:
        os.chmod(log, 0o600)
        result = subprocess.run(['docker', 'exec', '-i', DB, 'pg_restore', '-U', 'supabase_admin', '-d', 'template1', '--create', '--exit-on-error'],
                                stdin=dump, stdout=subprocess.DEVNULL, stderr=errors, timeout=3600)
    if result.returncode != 0:
        # Only the object the failure is about; the full message stays in the root-only log on this host.
        where = [l for l in log.read_text(errors='replace').splitlines() if 'from TOC entry' in l][:1]
        say('restore-db', ok=False, at=[re.sub(r"'[^']*'", "'…'", w)[:200] for w in where])
        raise Stop('pg_restore_failed')


def verifiers():
    lines = [line.strip() for line in sys.stdin.read().splitlines() if line.strip()]
    if not lines or not all(VERIFIER.fullmatch(line) for line in lines):
        raise Stop('verifier_lines_invalid')
    names = sorted(VERIFIER.fullmatch(line).group(1) for line in lines)
    psql('BEGIN;\n' + '\n'.join(lines) + '\nCOMMIT;\n', 'verifiers_apply_failed')
    state(verifiersCarried=len(names), verifierRoles=names)
    say('verifiers', carried=len(names), roles=names)


# ── storage ─────────────────────────────────────────────────────────────────────────────────────────

def api(method, path, body=None, mime='application/json', timeout=60, headers=None):
    key = env_value('SERVICE_ROLE_KEY')
    request = urllib.request.Request(GATEWAY + path, data=body, method=method,
                                     headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': mime, **(headers or {})})

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None
    return urllib.request.build_opener(NoRedirect).open(request, timeout=timeout)


def manifest():
    data = json.loads((point_dir() / 'storage/storage-manifest.json').read_text())
    for bucket in data['buckets']:
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', bucket['id']):
            raise Stop('unsafe_bucket_name')
        for item in bucket['objects']:
            key = item['key']
            if not isinstance(key, str) or key.startswith('/') or '\\' in key or any(p in ('', '.', '..') for p in key.split('/')) or re.search(r'[\x00-\x1f]', key):
                raise Stop('unsafe_object_key')
    return data


def object_path(bucket, key):
    return '/storage/v1/object/' + urllib.parse.quote(bucket, safe='') + '/' + '/'.join(urllib.parse.quote(p, safe='') for p in key.split('/'))


def restore_storage():
    data, root = manifest(), point_dir() / 'storage/objects'
    started = time.time()
    # Keep every column the upload may rewrite, except `version`: that names the file this host writes, and the
    # version rule says the destination assigns its own. Put back the rest after the bytes are in.
    psql('CREATE TABLE IF NOT EXISTS public.rora_restore_objects AS SELECT id, bucket_id, name, owner, owner_id, created_at, updated_at, last_accessed_at, metadata, user_metadata FROM storage.objects; REVOKE ALL ON public.rora_restore_objects FROM PUBLIC, anon, authenticated, service_role;', 'storage_snapshot_failed')
    # A retry keeps the first snapshot (taken before any upload). Cache-Control lives in the file's attributes on
    # this host, so it is sent with the bytes; the row's metadata is put back from the snapshot below.
    cache = dict(line.split('\t', 1) for line in psql("SELECT bucket_id || '/' || name || E'\\t' || coalesce(metadata->>'cacheControl', '') FROM public.rora_restore_objects;", 'storage_snapshot_failed').splitlines() if '\t' in line)
    uploaded = 0
    for bucket in data['buckets']:
        for item in bucket['objects']:
            source = root / bucket['id'] / item['key']
            if not source.resolve().is_relative_to(root.resolve()):
                raise Stop('object_outside_point')
            body = source.read_bytes()
            if len(body) != item['size'] or hashlib.sha256(body).hexdigest() != item['sha256']:
                raise Stop('point_object_hash_mismatch')
            try:
                extra = {'x-upsert': 'true'}
                if cache.get(bucket['id'] + '/' + item['key']):
                    extra['Cache-Control'] = cache[bucket['id'] + '/' + item['key']]
                api('POST', object_path(bucket['id'], item['key']), body, item.get('mime') or 'application/octet-stream', headers=extra).read()
            except urllib.error.HTTPError as error:
                raise Stop('storage_upload_http_%d' % error.code)
            uploaded += 1
    fixed = psql('''SET session_replication_role = replica;
WITH s AS (SELECT * FROM public.rora_restore_objects)
UPDATE storage.objects o SET id = s.id, owner = s.owner, owner_id = s.owner_id, created_at = s.created_at, updated_at = s.updated_at,
  last_accessed_at = s.last_accessed_at, metadata = s.metadata, user_metadata = s.user_metadata
FROM s WHERE o.bucket_id = s.bucket_id AND o.name = s.name;
SELECT count(*) FROM storage.objects o JOIN public.rora_restore_objects s USING (bucket_id, name)
 WHERE (o.id, o.owner, o.owner_id, o.created_at, o.updated_at, o.last_accessed_at, o.metadata, o.user_metadata)
   IS DISTINCT FROM (s.id, s.owner, s.owner_id, s.created_at, s.updated_at, s.last_accessed_at, s.metadata, s.user_metadata);
SELECT (SELECT count(*) FROM storage.objects) - (SELECT count(*) FROM public.rora_restore_objects);
DROP TABLE public.rora_restore_objects;''', 'storage_columns_restore_failed').split()
    if fixed != ['0', '0']:
        raise Stop('storage_columns_differ_after_restore')
    state(storageUploaded=uploaded, storageSeconds=round(time.time() - started, 1))
    say('restore-storage', uploaded=uploaded, columnsRestored=True, seconds=round(time.time() - started, 1))


# ── verify / cleanup ────────────────────────────────────────────────────────────────────────────────

def exact_counts(tables):
    sql = ['SELECT json_object_agg(t, c) FROM (VALUES']
    rows = []
    for name in tables:
        schema, _, rel = name.partition('.')
        rows.append("(%s, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM ONLY %%s', %s), false, true, '')))[1]::text::bigint)"
                    % (quote(name), quote(name)))
    sql.append(',\n'.join(rows) + ') AS v(t, c);')
    return json.loads(psql('\n'.join(sql), 'exact_counts_failed', timeout=1800))


def quote(text):
    return "'" + text.replace("'", "''") + "'"


def verify():
    current, started = state(), time.time()
    result = {'checkedAt': now(), 'point': current.get('point')}
    census_counts = json.loads((WORK / 'census.json').read_text())
    live = exact_counts(sorted(census_counts))
    diffs = sorted(t for t in census_counts if live.get(t) != census_counts[t])
    result['census'] = {'tables': len(census_counts), 'rows': sum(census_counts.values()), 'matching': len(census_counts) - len(diffs),
                        'differing': len(diffs), 'differingTables': diffs[:40]}
    data = manifest()
    fetched = bad = 0
    for bucket in data['buckets']:
        for item in bucket['objects']:
            try:
                with api('GET', '/storage/v1/object/authenticated/' + object_path(bucket['id'], item['key'])[len('/storage/v1/object/'):], timeout=120) as response:
                    body = response.read()
                ok = len(body) == item['size'] and hashlib.sha256(body).hexdigest() == item['sha256']
            except urllib.error.HTTPError:
                ok = False
            fetched += 1
            bad += 0 if ok else 1
    sample = next((b, o) for b in data['buckets'] for o in b['objects'] if o['size'] > 1024)
    try:
        with api('GET', '/storage/v1/object/authenticated/' + object_path(sample[0]['id'], sample[1]['key'])[len('/storage/v1/object/'):], headers={'Range': 'bytes=0-99'}) as response:
            ranged = (response.status, len(response.read()))
    except urllib.error.HTTPError as error:
        ranged = (error.code, 0)
    rows_now = int(psql('SELECT count(*) FROM storage.objects;', 'count_failed').strip())
    result['storage'] = {'objects': sum(len(b['objects']) for b in data['buckets']), 'buckets': len(data['buckets']), 'rows': rows_now, 'fetched': fetched,
                         'byteMismatches': bad, 'rangeStatus': ranged[0], 'rangeBytes': ranged[1]}
    listeners = subprocess.run(['ss', '-H', '-ltn'], stdout=subprocess.PIPE).stdout.decode().split('\n')
    exposed = sorted({l.split()[3] for l in listeners if l.strip() and re.search(r'(^|\s)(0\.0\.0\.0|\[::\]|\*):(8000|5432|6543|53)\s', l)})
    result['listeners'] = {'wildcardDataPorts': exposed, 'dataPorts': sorted({l.split()[3] for l in listeners if re.search(r':(8000|6543|5432|53)\s', l + ' ')})}
    images, wrong = {}, []
    for line in (KIT / 'stack/images.lock').read_text().splitlines():
        parts = line.split()
        if len(parts) != 3 or line.startswith('#'):
            continue
        out = subprocess.run(['docker', 'inspect', '-f', '{{.Image}}', parts[0]], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode().strip()
        digests = subprocess.run(['docker', 'image', 'inspect', '-f', '{{join .RepoDigests " "}}', out], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode() if out else ''
        images[parts[0]] = parts[2] in digests
        if parts[2] not in digests:
            wrong.append(parts[0])
    result['images'] = {'pinned': len(images), 'matching': len(images) - len(wrong), 'notMatching': wrong}
    result['ok'] = not diffs and not bad and fetched == rows_now and ranged[0] == 206 and not exposed and not wrong
    result['seconds'] = round(time.time() - started, 1)
    path = WORK / 'verify.json'
    path.write_text(json.dumps(result, indent=1))
    os.chmod(path, 0o600)
    say('verify', **result)
    if not result['ok']:
        raise Stop('verify_failed')


def cleanup():
    current = state()
    for key in ('pointDirectory',):
        if current.get(key) and pathlib.Path(current[key]).exists():
            subprocess.run(['find', current[key], '-type', 'f', '-exec', 'shred', '-n', '1', '-u', '{}', '+'], check=False)
            shutil.rmtree(current[key], ignore_errors=True)
    if (WORK / 'points').exists():
        shutil.rmtree(WORK / 'points', ignore_errors=True)
    for name in ('pg_restore.err',):
        if (WORK / name).exists():
            subprocess.run(['shred', '-u', str(WORK / name)], check=False)
    state(pointDirectory=None, pointFile=None, cleanedAt=now())
    say('cleanup', decryptedPointRemoved=True, ciphertextRemoved=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command')
    parser.add_argument('arg', nargs='?')
    parser.add_argument('--expect')
    parser.add_argument('--operator', default='ubuntu')
    args = parser.parse_args()
    os.umask(0o077)
    commands = {'fetch': lambda: fetch(args.expect), 'decrypt': decrypt, 'census': census, 'configure': lambda: configure(args.arg or '', args.operator),
                'restore-db': restore_db, 'verifiers': verifiers, 'restore-storage': restore_storage, 'verify': verify, 'cleanup': cleanup}
    if args.command not in commands:
        raise SystemExit('unknown command')
    try:
        commands[args.command]()
    except Stop as stop:
        say(args.command, ok=False, code=str(stop))
        raise SystemExit(1)


if __name__ == '__main__':
    main()
