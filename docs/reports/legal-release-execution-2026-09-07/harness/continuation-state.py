#!/usr/bin/env python3
"""Small sequential checkpoint and targeted recovery helper; no repository scan."""
from pathlib import Path
from datetime import datetime, timezone
import json, sys, shutil, hashlib

root = Path(__file__).resolve().parents[4]
report = Path(__file__).resolve().parents[1]
progress = report / 'execution-progress.json'
state = json.loads(progress.read_text())
now = datetime.now(timezone.utc).isoformat()
mode, *args = sys.argv[1:]
if mode == 'backup':
    recovery = Path('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/continuation-20260909')
    recovery.mkdir(mode=0o700, exist_ok=True)
    ledger = recovery / 'incremental.json'
    entries = json.loads(ledger.read_text()) if ledger.exists() else {}
    for name in args:
        source = (root / name).resolve()
        source.relative_to(root)
        if name not in entries:
            target = recovery / name
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            entries[name] = {'at': now, 'existed': source.exists()}
            if source.exists():
                shutil.copy2(source, target)
                target.chmod(0o600)
                entries[name]['sha256'] = hashlib.sha256(target.read_bytes()).hexdigest()
        if name not in state['changedPaths']: state['changedPaths'].append(name)
    ledger.write_text(json.dumps(entries, indent=2)+'\n')
    ledger.chmod(0o600)
elif mode == 'stage':
    state.update(stage=args[0], nextAction=args[1], activeOwnedJob=None)
    if len(args)>2: state['checks'][args[0]] = args[2]
elif mode == 'job':
    state['activeOwnedJob'] = args[0] if args else None
elif mode == 'pressure':
    sample = {'at': now, 'job': args[0] if args else None, 'meminfo': {}, 'swap': {}, 'pressure': {}}
    for line in Path('/proc/meminfo').read_text().splitlines():
        key, value = line.split(':', 1)
        if key in ['MemAvailable','SwapTotal','SwapFree']: sample['meminfo'][key] = value.strip()
    for line in Path('/proc/vmstat').read_text().splitlines():
        key, value = line.split()
        if key in ['pswpin','pswpout']: sample['swap'][key] = int(value)
    for kind in ['io','memory']:
        f = Path('/proc/pressure') / kind
        if f.exists(): sample['pressure'][kind] = f.read_text().strip()
    with (report/'public-cache-resource-execution.jsonl').open('a') as log: log.write(json.dumps(sample)+'\n')
    state['lastResourceObservation'] = sample
    print(json.dumps(sample))
else:
    raise SystemExit('Unknown checkpoint operation')
state['updatedAt'] = now
progress.write_text(json.dumps(state, indent=2)+'\n')
if mode != 'pressure': print('Checkpoint:', mode)
