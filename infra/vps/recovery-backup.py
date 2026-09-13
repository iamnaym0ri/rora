#!/usr/bin/env python3
"""Single-host staging, encrypted recovery points on an approved mounted destination.
No scheduling/retention approval is inferred. See recovery-backup.config.example.json.
"""
import argparse, datetime, re, fcntl, hashlib, json, logging, os, pathlib, resource, shutil, subprocess, tarfile, tempfile, time, urllib.parse, urllib.request
logging.basicConfig(level=logging.INFO, format='%(levelname)s recovery %(message)s')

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

def expire(destination, keep):
    if not 1 <= keep <= 30: raise RuntimeError('bounded_retention_required')
    points = sorted(pathlib.Path(destination).glob('rora-recovery-*.cms'), reverse=True)
    for item in points[keep:]:
        if item.is_symlink(): raise RuntimeError('unsafe_recovery_point')
        item.unlink()
    return max(0, len(points)-keep)

def backup(config):
    started = time.time(); dest = pathlib.Path(config['destination']); cert = pathlib.Path(config['certificate'])
    if config.get('approved') is not True or config.get('keyRecoveryTested') is not True: raise RuntimeError('destination_retention_and_key_approval_required')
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
            stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
            pending=dest/('rora-recovery-'+stamp+'.partial'); complete=pending.with_suffix('.cms')
            try: seal(root,pending,cert);pending.rename(complete)
            finally: pending.unlink(missing_ok=True)
            removed=expire(dest,int(config['keepDaily']))
            return {'state':'succeeded','completedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'durationSeconds':round(time.time()-started,2),'bytes':complete.stat().st_size,'objects':len(objects),'expired':removed,'point':complete.name,'destinationMode':mode,'survivesHostLoss':mode=='independent_mount','keyDecryption':'requires_independently_held_private_key'}

if __name__ == '__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--config');parser.add_argument('--decrypt');parser.add_argument('--directory');parser.add_argument('--certificate');parser.add_argument('--key');args=parser.parse_args()
    os.umask(0o077)
    try:
        if args.decrypt: unseal(args.decrypt,args.directory,args.certificate,args.key);logging.info('decrypted and hashes verified; quarantine restore and fresh authority still required')
        else:
            config=json.loads(pathlib.Path(args.config).read_text());status=backup(config)
            # A rehearsal configuration names its own status file so it can never
            # overwrite the production job's last-run record.
            pathlib.Path(config.get('statusFile','/var/lib/rora-recovery/status.json')).write_text(json.dumps(status));logging.info('encrypted recovery point completed')
    except Exception as error:
        # No private filenames, credentials or provider response text in logs.
        logging.error('recovery failed; inspect restricted status and retry (%s)',type(error).__name__)
        status_path=pathlib.Path((json.loads(pathlib.Path(args.config).read_text()).get('statusFile') if args.config and pathlib.Path(args.config).is_file() else None) or '/var/lib/rora-recovery/status.json')
        if status_path.parent.exists():
            previous=json.loads(status_path.read_text()) if status_path.exists() else {}
            now=datetime.datetime.now(datetime.timezone.utc).isoformat()
            status_path.write_text(json.dumps({'state':'failed','firstFailedAt':previous.get('firstFailedAt') or now,'failedAt':now,'lastSucceededAt':previous.get('completedAt') or previous.get('lastSucceededAt'),'errorType':type(error).__name__,'errorCode':str(error) if re.fullmatch('[a-z_]{1,100}',str(error)) else 'recovery_operation_failed'}))
        raise SystemExit(1)
