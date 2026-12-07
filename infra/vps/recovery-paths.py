#!/usr/bin/env python3
"""The recovery job's write paths, checked against its systemd unit (#2989).

The unit runs under ProtectSystem=strict, so the job can write only where ReadWritePaths= allows. Those entries carry a
'-' prefix: systemd skips a path that does not exist, so an absent independent mount does not fail the unit at
NAMESPACE (status 226). The same prefix also hides a path the job NEEDS: if it is missing, systemd skips it, the
directory stays read-only and every run fails with OSError. That is what happened on the first night of the new data
host (#2986): the same-host destination had never been created.

  recovery-paths.py --config /etc/rora-recovery/config.json --unit /etc/systemd/system/rora-recovery.service [--create]

--create makes a same_host destination (root, 0700), as recovery-backup.py requires. Then every path the job writes
(staging, the status file's directory, the destination) must be covered by a ReadWritePaths= entry and must exist; an
independent_mount destination must also be mounted. Any miss prints a FAIL line and exits 1. An entry the configured
mode never writes (the other mode's destination) is reported as unused, not a failure. A config that is not approved
yet is not checked (the job refuses to run it anyway); re-run the installer after approving it.
"""
import argparse, json, os, pathlib, sys

DEFAULT_STAGING = '/var/lib/rora-recovery'
DEFAULT_STATUS = '/var/lib/rora-recovery/status.json'


def unit_write_paths(unit_text):
    """Every ReadWritePaths= entry as (path, optional). An empty assignment resets the list, as in systemd."""
    entries = []
    for line in unit_text.splitlines():
        line = line.strip()
        if not line.startswith('ReadWritePaths='):
            continue
        value = line.split('=', 1)[1].strip()
        if not value:
            entries = []
            continue
        for token in value.split():
            optional = token.lstrip('+').startswith('-')
            entries.append((token.lstrip('-+'), optional))
    return entries


def needed_paths(config):
    """The directories the job writes, by name."""
    return {
        'staging': str(config.get('staging') or DEFAULT_STAGING),
        'status': str(pathlib.PurePosixPath(config.get('statusFile') or DEFAULT_STATUS).parent),
        'destination': str(config.get('destination') or ''),
    }


def _under(path, root):
    path, root = pathlib.PurePosixPath(path), pathlib.PurePosixPath(root)
    return path == root or root in path.parents


def check(config, unit_text, create=False, fs_root='/'):
    """{'ok', 'problems', 'paths', 'unused'}. fs_root lets a test run it against a scratch directory."""
    base = pathlib.Path(fs_root)
    on_disk = lambda path: base / str(path).lstrip('/')
    if config.get('approved') is not True:
        return {'ok': True, 'skipped': 'config_not_approved', 'problems': [], 'paths': {}, 'unused': []}
    mode = config.get('destinationMode', 'independent_mount')
    needed = needed_paths(config)
    problems = []
    if not needed['destination'].startswith('/') or needed['destination'] == '/':
        return {'ok': False, 'problems': ['destination_not_absolute'], 'paths': {}, 'unused': []}
    if create and mode == 'same_host':
        target = on_disk(needed['destination'])
        target.mkdir(mode=0o700, parents=True, exist_ok=True)
        os.chmod(target, 0o700)
        if os.geteuid() == 0:
            os.chown(target, 0, 0)
    entries = unit_write_paths(unit_text)
    paths = {}
    for name, path in needed.items():
        listed = any(_under(path, entry) for entry, _ in entries)
        exists = on_disk(path).is_dir()
        paths[name] = {'path': path, 'listed': listed, 'exists': exists}
        if not listed:
            problems.append(f'{name}_not_writable_in_unit')
        if not exists:
            problems.append(f'{name}_missing')
    dest = on_disk(needed['destination'])
    if mode == 'independent_mount' and dest.is_dir() and fs_root == '/' and not os.path.ismount(dest):
        problems.append('destination_not_mounted')
    if mode == 'same_host' and dest.is_dir():
        st = dest.stat()
        if st.st_mode & 0o077 or (os.geteuid() == 0 and st.st_uid != 0):
            problems.append('destination_not_root_0700')
    unused = [entry for entry, _ in entries if not any(_under(path, entry) for path in needed.values())]
    return {'ok': not problems, 'mode': mode, 'problems': problems, 'paths': paths, 'unused': unused}


def main(argv=None):
    parser = argparse.ArgumentParser(description='Check the recovery job write paths against its unit')
    parser.add_argument('--config', default='/etc/rora-recovery/config.json')
    parser.add_argument('--unit', default='/etc/systemd/system/rora-recovery.service')
    parser.add_argument('--create', action='store_true')
    args = parser.parse_args(argv)
    config = json.loads(pathlib.Path(args.config).read_text())
    result = check(config, pathlib.Path(args.unit).read_text(), create=args.create)
    print(json.dumps({'step': 'recovery-paths', **result}))
    if not result['ok']:
        print('FAIL recovery-paths: ' + ', '.join(result['problems']) + ' (the job cannot write there; every run would fail)', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
