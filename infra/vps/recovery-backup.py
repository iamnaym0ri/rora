#!/usr/bin/env python3
"""Single-host staging, encrypted recovery points on an approved mounted destination.
No scheduling/retention approval is inferred. See recovery-backup.config.example.json.
"""
import argparse, datetime, re, fcntl, hashlib, json, logging, os, pathlib, resource, shutil, subprocess, tarfile, tempfile, time, urllib.parse, urllib.request

class JournalPriority(logging.Formatter):
    # Under systemd a leading <N> sets the journal priority, so `journalctl -p err -u rora-recovery`
    # lists failures and review escalations without matching message text.
    def format(self, record):
        return '<%d>%s' % ({logging.CRITICAL: 2, logging.ERROR: 3, logging.WARNING: 4}.get(record.levelno, 6), super().format(record))
_handler = logging.StreamHandler()
_handler.setFormatter((JournalPriority if os.environ.get('JOURNAL_STREAM') else logging.Formatter)('%(levelname)s recovery %(message)s'))
logging.basicConfig(level=logging.INFO, handlers=[_handler])

def run(args, **kwargs):
    return subprocess.run(args, check=True, timeout=kwargs.pop('timeout', 600), stdout=subprocess.PIPE, stderr=subprocess.PIPE, **kwargs).stdout

def file_hash(file):
    with open(file, 'rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()

def seal(directory, target, certificate):
    # CMS authenticated AES-256-GCM envelope: the scheduled host only needs the public certificate.
    with tempfile.TemporaryFile() as errors:
        tar = subprocess.Popen(['tar', '-C', str(directory), '-czf', '-', '.'], stdout=subprocess.PIPE, stderr=errors)
        try:
            run(['openssl', 'cms', '-encrypt', '-binary', '-aes-256-gcm', '-stream', '-outform', 'DER', '-out', str(target), str(certificate)], stdin=tar.stdout)
            tar.stdout.close()
            if tar.wait(timeout=600): raise RuntimeError('archive_failed')
        finally:
            if tar.poll() is None: tar.kill(); tar.wait()
    os.chmod(target, 0o600)

def unseal(archive, directory, certificate, private_key):
    target = pathlib.Path(directory)
    if target.exists(): raise RuntimeError('new_private_restore_directory_required')
    target.mkdir(mode=0o700)
    with tempfile.TemporaryFile() as plain:
        subprocess.run(['openssl', 'cms', '-decrypt', '-binary', '-inform', 'DER', '-in', str(archive), '-recip', str(certificate), '-inkey', str(private_key)], check=True, timeout=600, stdout=plain, stderr=subprocess.DEVNULL)
        plain.seek(0)
        with tarfile.open(fileobj=plain, mode='r:gz') as bundle:
            for member in bundle.getmembers():
                if member.issym() or member.islnk() or not (member.isfile() or member.isdir()) or not (target / member.name).resolve().is_relative_to(target.resolve()): raise RuntimeError('unsafe_archive')
            bundle.extractall(target, filter='data')
    expected = json.loads((target / 'hashes.json').read_text())
    for name, digest in expected.items():
        if file_hash(target / name) != digest: raise RuntimeError('recovery_hash_mismatch')
    return len(expected)

POINT_NAME = re.compile(r'rora-recovery-(\d{8}T\d{6}Z)\.cms')
# Review thresholds for the daily timer (04:15 UTC plus up to five minutes): a newest point older than
# 26 hours means a daily point is missing; older than 36 hours means a second consecutive one is.
REVIEW_STALE = datetime.timedelta(hours=26)
REVIEW_ESCALATE = datetime.timedelta(hours=36)

def utc_now():
    return datetime.datetime.now(datetime.timezone.utc)

def error_code(error):
    # Only the job's own constant codes pass; OS, parser and provider messages contain spaces or quotes.
    return str(error) if re.fullmatch('[a-z0-9_]{1,100}', str(error)) else 'recovery_operation_failed'

def completed_points(destination):
    # Newest first. A name this job never writes is counted, flagged for review and never removed.
    points, unrecognized = [], 0
    for item in pathlib.Path(destination).glob('rora-recovery-*.cms'):
        match = POINT_NAME.fullmatch(item.name)
        try: at = datetime.datetime.strptime(match.group(1), '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc) if match else None
        except ValueError: at = None
        if at is None: unrecognized += 1; continue
        if item.is_symlink() or not item.is_file(): raise RuntimeError('unsafe_recovery_point')
        points.append((at, item))
    return sorted(points, key=lambda point: point[0], reverse=True), unrecognized

def expire(destination, keep, now):
    """keepDaily = N keeps the newest point of each of the N most recent UTC days (today and the N-1
    days before it) and removes every other point, on every run. The newest completed point is kept
    whatever its age: while backups fail it is the last usable recovery point, so it stays, flagged
    for review, until a newer point succeeds, and that run removes it."""
    if not 1 <= keep <= 30: raise RuntimeError('bounded_retention_required')
    points, unrecognized = completed_points(destination)
    first_day = now.astimezone(datetime.timezone.utc).date() - datetime.timedelta(days=keep - 1)
    kept, days = [], set()
    for index, (at, item) in enumerate(points):
        if index == 0 or (at.date() >= first_day and at.date() not in days):
            kept.append(at); days.add(at.date())
        else:
            item.unlink()
    return {'keepDaily': keep, 'windowStartsAt': datetime.datetime.combine(first_day, datetime.time(), datetime.timezone.utc).isoformat(),
            'points': len(kept), 'removed': len(points) - len(kept), 'unrecognized': unrecognized,
            'newestPointAt': kept[0].isoformat() if kept else None, 'oldestPointAt': kept[-1].isoformat() if kept else None,
            'lastUsablePointPastWindow': bool(kept) and kept[0].date() < first_day}

def checked_destination(config):
    if config.get('approved') is not True or config.get('keyRecoveryTested') is not True: raise RuntimeError('destination_retention_and_key_approval_required')
    dest = pathlib.Path(config['destination'])
    mode = config.get('destinationMode', 'independent_mount')
    if mode not in ('independent_mount', 'same_host'): raise RuntimeError('unknown_destination_mode')
    if not dest.is_absolute() or dest.is_symlink() or dest == pathlib.Path('/'): raise RuntimeError('approved_destination_required')
    if mode == 'independent_mount':
        # A separately mounted filesystem: the only mode that can be independent of this host's disk.
        if not os.path.ismount(dest): raise RuntimeError('approved_independent_mount_required')
    else:
        # SAME-HOST mode (owner-authorized, beta stage): a restricted directory on
        # this VPS. It does NOT survive loss of the VPS and its disk together.
        # It must be outside the captured sources and the staging area, must be
        # a plain root-only directory, and is never described as independent.
        forbidden = [pathlib.Path('/opt/rora-data'), pathlib.Path(config.get('staging', '/var/lib/rora-recovery')), pathlib.Path('/var/lib/rora-recovery')]
        if any(dest == f or dest.is_relative_to(f) or f.is_relative_to(dest) for f in forbidden): raise RuntimeError('same_host_destination_overlaps_sources')
        dest.mkdir(mode=0o700, parents=True, exist_ok=True)
        st = dest.stat()
        if st.st_uid != 0 or (st.st_mode & 0o077): raise RuntimeError('same_host_destination_must_be_root_0700')
    return dest, mode

def backup(config, clock=utc_now):
    started = time.time(); dest, mode = checked_destination(config); cert = pathlib.Path(config['certificate'])
    if not cert.is_file(): raise RuntimeError('recovery_public_certificate_required')
    staging = pathlib.Path(config.get('staging', '/var/lib/rora-recovery'))
    staging.mkdir(mode=0o700, exist_ok=True)
    max_bytes = min(int(config.get('maxBytes', 4*1024**3)), 16*1024**3)
    if min(shutil.disk_usage(staging).free, shutil.disk_usage(dest).free) < max_bytes*2: raise RuntimeError('insufficient_recovery_space')
    with open(staging / 'lock', 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        # Retry removes only our incomplete staging directories after a crash.
        for old in staging.glob('point-*'):
            if old.is_dir() and not old.is_symlink(): shutil.rmtree(old)
        with tempfile.TemporaryDirectory(prefix='point-', dir=staging) as temporary:
            root = pathlib.Path(temporary)
            sql = lambda query: run(['docker','exec','supabase-db','psql','-X','-U','supabase_admin','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c',query])
            census_query = "SELECT coalesce(json_agg(x ORDER BY bucket_id,name),'[]'::json) FROM (SELECT bucket_id,name,version,metadata FROM storage.objects) x"
            before = sql(census_query); objects = json.loads(before)
            if len(objects) > int(config.get('maxObjects', 10000)): raise RuntimeError('recovery_inventory_limit')
            # Stable before/after storage version census fences the dump and byte copy.
            # If concurrent replacement/deletion changes it, discard and retry next tick.
            with open(root / 'database.dump','wb') as out:
                subprocess.run(['docker','exec','supabase-db','pg_dump','-U','supabase_admin','-d','postgres','-Fc','-Z','1'],stdout=out,stderr=subprocess.DEVNULL,timeout=900,check=True,preexec_fn=lambda: resource.setrlimit(resource.RLIMIT_FSIZE,(max_bytes,max_bytes)))
            (root/'roles.sql').write_bytes(run(['docker','exec','supabase-db','pg_dumpall','-U','supabase_admin','--roles-only','--no-role-passwords']))
            config_root=pathlib.Path('/opt/rora-data')
            for name in config.get('recoveryConfig', ['supabase/.env','supabase/docker-compose.yml','private-dns/docker-compose.yml']):
                source=(config_root/name).resolve()
                if not source.is_relative_to(config_root) or not source.is_file(): raise RuntimeError('missing_recovery_configuration')
                if source.stat().st_size>1024*1024: raise RuntimeError('recovery_configuration_file_limit')
                target=root/'configuration'/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(source,target)
            env=dict(line.strip().split('=',1) for line in (config_root/'supabase/.env').read_text().splitlines() if '=' in line and not line.lstrip().startswith('#'))
            key=env['SERVICE_ROLE_KEY'].strip('"\''); origin=config['storageOrigin']
            # Explicit operator-configured trusted private storage origin only.
            if not origin.startswith('http://') or urllib.parse.urlparse(origin).hostname not in ['127.0.0.1',config.get('privateHost')]: raise RuntimeError('trusted_storage_origin_required')
            total=(root/'database.dump').stat().st_size; buckets={}
            for obj in objects:
                bucket=obj['bucket_id'];name=obj['name'];relative=pathlib.PurePosixPath(bucket)/name
                if relative.is_absolute() or '..' in relative.parts or '\\' in str(relative): raise RuntimeError('unsafe_storage_key')
                target=root/'storage'/'objects'/relative;target.parent.mkdir(parents=True,exist_ok=True)
                url=origin.rstrip('/')+'/storage/v1/object/authenticated/'+urllib.parse.quote(bucket,safe='')+'/'+urllib.parse.quote(name,safe='/')
                req=urllib.request.Request(url,headers={'apikey':key,'Authorization':'Bearer '+key})
                digest=hashlib.sha256();size=0
                # Never follow a private-service redirect with credentials.
                class NoRedirect(urllib.request.HTTPRedirectHandler):
                    def redirect_request(self,*args): return None
                with urllib.request.build_opener(NoRedirect).open(req,timeout=30) as response, open(target,'wb') as out:
                    while chunk := response.read(1024*1024):
                        total+=len(chunk);size+=len(chunk)
                        if total>max_bytes: raise RuntimeError('recovery_byte_limit')
                        digest.update(chunk);out.write(chunk)
                buckets.setdefault(bucket,[]).append({'key':name,'size':size,'sha256':digest.hexdigest(),'mime':(obj.get('metadata') or {}).get('mimetype')})
            if sql(census_query)!=before: raise RuntimeError('storage_changed_during_recovery_point_retry')
            (root/'storage').mkdir(exist_ok=True)
            (root/'storage'/'storage-manifest.json').write_text(json.dumps({'buckets':[{'id':k,'public':False,'objects':v} for k,v in buckets.items()]}))
            (root/'hashes.json').write_text(json.dumps({str(p.relative_to(root)):file_hash(p) for p in root.rglob('*') if p.is_file()}))
            stamp=clock().strftime('%Y%m%dT%H%M%SZ')
            pending=dest/('rora-recovery-'+stamp+'.partial'); complete=pending.with_suffix('.cms')
            try: seal(root,pending,cert);pending.rename(complete)
            finally: pending.unlink(missing_ok=True)
            return {'state':'succeeded','completedAt':clock().isoformat(),'durationSeconds':round(time.time()-started,2),'bytes':complete.stat().st_size,'objects':len(objects),'point':complete.name,'destinationMode':mode,'survivesHostLoss':mode=='independent_mount','keyDecryption':'requires_independently_held_private_key'}

OFFHOST_REMOTE = re.compile(r'[A-Za-z0-9_-]{1,64}:[A-Za-z0-9._/-]{0,200}')

def offhost_copy(config, point, clock=utc_now, runner=run):
    """The off-host copy of a completed point (PLATFORM-SWEEP PS-OPS-INFRA-036, owner decision C1).
    The point is already sealed to the public certificate, so the off-host store only ever holds
    ciphertext and this host never holds the decryption key (kept off the VPS by the owner). Use a
    key-based rclone remote whose credential can write (and, for 'download' verification, read) but not
    delete or overwrite: retention there is the provider's lifecycle rule, so a compromised host cannot
    erase the off-host history. Raises a constant code on any failure."""
    off = config.get('offhost') or {}
    remote = str(off.get('rcloneRemote', ''))
    if not OFFHOST_REMOTE.fullmatch(remote) or '..' in remote: raise RuntimeError('offhost_remote_invalid')
    verify = off.get('verify', 'download')
    if verify not in ('download', 'list'): raise RuntimeError('offhost_verify_mode_invalid')
    staging = pathlib.Path(config.get('staging', '/var/lib/rora-recovery'))
    staging.mkdir(mode=0o700, parents=True, exist_ok=True)
    base = ['rclone', '--config', str(off.get('rcloneConfig', '/etc/rora-recovery/rclone.conf')), '--cache-dir', str(staging / 'rclone-cache'),
            '--retries', '3', '--low-level-retries', '3']
    target = remote.rstrip('/') + '/' + point.name
    try: runner(base + ['copyto', '--immutable', str(point), target], timeout=1800)
    except Exception: raise RuntimeError('offhost_copy_failed')
    size = point.stat().st_size
    try:
        if verify == 'download':
            with tempfile.TemporaryDirectory(prefix='offhost-', dir=staging) as directory:
                back = pathlib.Path(directory) / 'verify.cms'
                runner(base + ['copyto', target, str(back)], timeout=1800)
                same = back.is_file() and file_hash(back) == file_hash(point)
        else:
            listing = json.loads(runner(base + ['lsjson', target], timeout=120) or b'[]')
            same = len(listing) == 1 and int(listing[0].get('Size', -1)) == size
    except Exception: raise RuntimeError('offhost_verification_failed')
    if not same: raise RuntimeError('offhost_verification_failed')
    return {'state': 'copied', 'point': point.name, 'copiedAt': clock().isoformat(), 'bytes': size, 'verified': verify}

def offhost_step(config, status, previous, clock, offhost):
    # Only for a configured destination; an unconfigured job keeps its status shape unchanged.
    prior = previous.get('offhost') or {}
    if status.get('state') == 'succeeded' and status.get('point'):
        try: result = offhost(config, pathlib.Path(config['destination']) / status['point'], clock)
        except Exception as failure: result = {'state': 'failed', 'errorCode': error_code(failure), 'failedAt': clock().isoformat()}
    else:
        result = {'state': 'no_new_point'}
    result['lastCopiedAt'] = result.get('copiedAt') or prior.get('lastCopiedAt')
    result['lastCopiedPoint'] = result.get('point') if result.get('copiedAt') else prior.get('lastCopiedPoint')
    return result

def offhost_listing(config, runner=run):
    """REFINEMENT #2752: the off-host points, read-only, for the published listing: how many there are and when the
    oldest was made (from its name). Never names or provider text. 'unreadable' on any failure."""
    off = (config or {}).get('offhost') or {}
    if not off: return {'state': 'not_configured'}
    remote = str(off.get('rcloneRemote', ''))
    if not OFFHOST_REMOTE.fullmatch(remote) or '..' in remote: return {'state': 'unreadable'}
    staging = pathlib.Path(config.get('staging', '/var/lib/rora-recovery'))
    base = ['rclone', '--config', str(off.get('rcloneConfig', '/etc/rora-recovery/rclone.conf')), '--cache-dir', str(staging / 'rclone-cache'),
            '--retries', '3', '--low-level-retries', '3']
    try:
        listing = json.loads(runner(base + ['lsjson', '--files-only', remote.rstrip('/') + '/'], timeout=120) or b'[]')
        times = []
        for item in listing:
            match = POINT_NAME.fullmatch(str(item.get('Name', '')))
            if match: times.append(datetime.datetime.strptime(match.group(1), '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc))
    except Exception: return {'state': 'unreadable'}
    return {'state': 'listed', 'objects': len(times), 'oldestAt': min(times).isoformat() if times else None}

def _sql_time(value):
    if value is None: return 'NULL'
    text = value.isoformat() if isinstance(value, datetime.datetime) else str(value)
    if not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]{8,15}(\+00:00|Z)', text): raise RuntimeError('listing_time_invalid')
    datetime.datetime.fromisoformat(text.replace('Z', '+00:00'))
    return "'" + text + "'::timestamptz"

def publish_listing(config, status, now, runner=run, listing=offhost_listing):
    """REFINEMENT #2752: publish point times (never file names or contents) to public.recovery_point_listing so the
    automatic deletion verification reads the actual backup listing. Without a readable local retention result
    nothing is published: the listing then goes stale and the verification treats it as unreadable. A failure is
    logged and never fails the backup run."""
    retention = status.get('retention') or {}
    if 'error' in retention or 'points' not in retention: return {'state': 'skipped'}
    try:
        off = listing(config, runner)
        state = off.get('state') if off.get('state') in ('listed', 'unreadable', 'not_configured') else 'unreadable'
        objects = int(off['objects']) if state == 'listed' else None
        sql = ('INSERT INTO public.recovery_point_listing(id,reported_at,local_points,local_oldest_at,local_newest_at,'
               'offhost_state,offhost_objects,offhost_oldest_at,review_required) VALUES(1,%s,%d,%s,%s,\'%s\',%s,%s,%s) '
               'ON CONFLICT(id) DO UPDATE SET reported_at=excluded.reported_at,local_points=excluded.local_points,'
               'local_oldest_at=excluded.local_oldest_at,local_newest_at=excluded.local_newest_at,offhost_state=excluded.offhost_state,'
               'offhost_objects=excluded.offhost_objects,offhost_oldest_at=excluded.offhost_oldest_at,review_required=excluded.review_required') % (
               _sql_time(now), int(retention['points']), _sql_time(retention.get('oldestPointAt')), _sql_time(retention.get('newestPointAt')),
               state, 'NULL' if objects is None else str(objects), _sql_time(off.get('oldestAt') if state == 'listed' else None),
               'true' if (status.get('review') or {}).get('required') else 'false')
        runner(['docker', 'exec', 'supabase-db', 'psql', '-X', '-U', 'supabase_admin', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql], timeout=60)
        return {'state': 'published', 'offhost': state}
    except Exception as failure:
        logging.error('recovery listing not published (%s)', error_code(failure))
        return {'state': 'failed', 'errorCode': error_code(failure)}

def retain(config, now):
    # After every attempt, successful or failed: under the job's lock, and only for an approved
    # destination that passes the same checks a backup does.
    try:
        if config is None: raise RuntimeError('recovery_configuration_unreadable')
        dest, _ = checked_destination(config)
        staging = pathlib.Path(config.get('staging', '/var/lib/rora-recovery'))
        staging.mkdir(mode=0o700, exist_ok=True)
        with open(staging / 'lock', 'w') as lock:
            try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError: return {'skipped': 'run_in_progress'}
            return expire(dest, int(config['keepDaily']), now)
    except Exception as error:
        return {'error': error_code(error)}

def review(state, retention, now, previous, offhost=None):
    """The job's review signal: kept in the status file and logged at error priority (critical when
    escalated). It stays open across runs and closes when a run finds nothing to review."""
    reasons = []
    if state == 'failed': reasons.append('backup_failed')
    if 'error' in retention: reasons.append('retention_not_applied')
    if retention.get('unrecognized'): reasons.append('unrecognized_files_in_destination')
    newest = datetime.datetime.fromisoformat(retention['newestPointAt']) if retention.get('newestPointAt') else None
    if 'points' in retention and newest is None: reasons.append('no_usable_recovery_point')
    if newest and now - newest > REVIEW_STALE: reasons.append('newest_point_older_than_a_day')
    if newest and newest - now > datetime.timedelta(minutes=10): reasons.append('point_dated_in_the_future')
    if retention.get('lastUsablePointPastWindow'): reasons.append('last_usable_point_kept_past_retention_window')
    offhost_last = None
    if offhost is not None:
        if offhost.get('state') == 'failed': reasons.append('offhost_copy_failed')
        offhost_last = datetime.datetime.fromisoformat(offhost['lastCopiedAt']) if offhost.get('lastCopiedAt') else None
        if offhost_last is None: reasons.append('no_offhost_copy')
        elif now - offhost_last > REVIEW_STALE: reasons.append('newest_offhost_copy_older_than_a_day')
    escalated = bool({'retention_not_applied', 'no_usable_recovery_point', 'point_dated_in_the_future', 'last_usable_point_kept_past_retention_window'} & set(reasons)) or bool(newest and now - newest > REVIEW_ESCALATE)
    # Only the off-host copy survives the loss of this host: two missed days escalate.
    if offhost is not None and offhost_last is not None and now - offhost_last > REVIEW_ESCALATE: escalated = True
    prior = previous.get('review') or {}
    result = {'required': bool(reasons), 'escalated': escalated, 'reasons': reasons}
    if reasons:
        result['since'] = (prior.get('since') if prior.get('required') else None) or now.isoformat()
        if escalated: result['escalatedSince'] = (prior.get('escalatedSince') if prior.get('escalated') else None) or now.isoformat()
    elif prior.get('required'):
        result['lastIncident'] = {'since': prior.get('since'), 'closedAt': now.isoformat(), 'reasons': prior.get('reasons'), 'escalated': bool(prior.get('escalated'))}
    if 'lastIncident' not in result and prior.get('lastIncident'): result['lastIncident'] = prior['lastIncident']
    return result

def record_run(config, clock=utc_now, attempt=backup, offhost=offhost_copy, publish=None):
    # One run: the attempt, then retention, then the review, written to the restricted status file.
    status_path = pathlib.Path((config or {}).get('statusFile') or '/var/lib/rora-recovery/status.json')
    try: previous = json.loads(status_path.read_text()) if status_path.is_file() else {}
    except (OSError, ValueError): previous = {}
    error = None
    try:
        if config is None: raise RuntimeError('recovery_configuration_unreadable')
        status = attempt(config, clock)
    except Exception as failure:
        # No private filenames, credentials or provider response text in the status or the logs.
        error = failure; failed_at = clock().isoformat()
        status = {'state':'failed','firstFailedAt':previous.get('firstFailedAt') or failed_at,'failedAt':failed_at,'lastSucceededAt':previous.get('completedAt') or previous.get('lastSucceededAt'),'errorType':type(failure).__name__,'errorCode':error_code(failure)}
    if config and config.get('offhost'): status['offhost'] = offhost_step(config, status, previous, clock, offhost)
    now = clock()
    status['retention'] = retain(config, now)
    status['review'] = review(status['state'], status['retention'], now, previous, status.get('offhost'))
    if publish is not None: status['listing'] = publish(config, status, now)
    if status_path.parent.exists(): status_path.write_text(json.dumps(status))
    if error is not None: logging.error('recovery failed; inspect restricted status and retry (%s)', type(error).__name__)
    else: logging.info('encrypted recovery point completed')
    if (status.get('offhost') or {}).get('state') == 'failed': logging.error('off-host copy failed (%s); the point stays on this host only', status['offhost']['errorCode'])
    if status['review']['required']:
        (logging.critical if status['review']['escalated'] else logging.error)('recovery review %s: %s', 'escalated' if status['review']['escalated'] else 'required', ','.join(status['review']['reasons']))
    return status

if __name__ == '__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--config');parser.add_argument('--decrypt');parser.add_argument('--directory');parser.add_argument('--certificate');parser.add_argument('--key');args=parser.parse_args()
    os.umask(0o077)
    if args.decrypt:
        try: unseal(args.decrypt,args.directory,args.certificate,args.key);logging.info('decrypted and hashes verified; quarantine restore and fresh authority still required')
        except Exception as error:
            logging.error('decryption failed (%s)',type(error).__name__);raise SystemExit(1)
    else:
        # A rehearsal configuration names its own status file so it can never
        # overwrite the production job's last-run record.
        try: config=json.loads(pathlib.Path(args.config).read_text())
        except Exception: config=None
        status=record_run(config, publish=publish_listing)
        if status['state']!='succeeded' or 'error' in status['retention']: raise SystemExit(1)
