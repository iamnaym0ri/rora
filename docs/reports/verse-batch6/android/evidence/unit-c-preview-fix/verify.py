"""Offline receipt; consumes native-input captures and hashed preservation only."""
import hashlib, json, sys
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOURCE = sys.argv[1]
checks = []
def read(path): return json.loads(path.read_text(encoding='utf-8-sig'))
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def check(name, value): checks.append({'name': name, 'pass': bool(value)})

fixture = ROOT / 'output/b6-unit-b-fixture.apk'
ordinary = ROOT / 'output/b6-unit-b-ordinary.apk'
installed = ROOT / 'output/b6-preview-installed.apk'
for version in ['V1', 'V2']:
 for palette in ['night', 'daylight']:
  for scale in ['100', '200']:
   key = f'{version}-{palette}-{scale}'
   capture_dir = HERE / 'geometry-b879' if scale == '100' else HERE
   r = read(capture_dir / (key + '-receipt.json'))
   check(key + ': exact fixture/source', r['source'] == ('b879a2265b4825e4fab0ced511cbd25a63213c29' if scale == '100' else SOURCE) and r['fixtureSha256'] == ('17d1dbbd254c12ab487d00d08278a0e92a7662dc228b833328179005edb03fc7' if scale == '100' else sha(fixture)))
   check(key + ': four captures', len(r['results']) == 4)
   check(key + ': Main return', r['finish']['route'].startswith('/main/'))
   for capture in r['results']:
    name = key + '-' + capture['name']
    check(name + ': screenshot', (capture_dir / (name + '.png')).is_file())
    check(name + ': outer held', capture['outer'] == 0 and capture['scale'] == 1)
    check(name + ': text fits', all(not b['outside'] and not b['textOutside'] and b['scrollWidth'] <= b['width']+1 for b in capture['rows']))
    check(name + ': complete scope and selector', 'Entire Verse' in capture['scope'] and capture['stateLines'] == 1)
    if scale == '200': check(name + ': palette contrast', not capture['contrast']['failures'])
    pop = read(capture_dir / (name + '-popover.json'))
    check(name + ': popover contained', pop is None if capture['name'] == 'preview' else pop is not None and not pop['outside'])
   scale_state = read(capture_dir / (key + '-scale-' + scale + '.json'))
   check(key + ': isolated CSS scale', scale_state['origin'] == 'https://b6-reader-fixture.local' and not scale_state['systemSettingsChanged'])
   check(key + ': scale restored', all(not v for _, v in read(capture_dir / (key + '-scale-restore.json'))['properties']))

before, after = read(HERE / 'before.json'), read(HERE / 'after.json')
check('account30', before['accounts'] == after['accounts'] == [30])
check('all12 drafts / zero actions', before['drafts'] == after['drafts'] == 12 and before['actions'] == after['actions'] == 0 and before['mutations'] == after['mutations'] == 0)
check('working/durable journal unchanged', before['journalHash'] == after['journalHash'] == before['workingHash'] == after['workingHash'])
check('each retained row unchanged', before['rows'] == after['rows'])
check('recovery storage unchanged', before['storage'] == after['storage'])
old={(c['domain'],c['name']):c['valueHash'] for c in before['cookies']}; new={(c['domain'],c['name']):c['valueHash'] for c in after['cookies']}
cookie_changes=[key[1] for key in old if old[key]!=new.get(key)]
check('sign-in/push retained; only CSRF may renew', all(name=='XSRF-TOKEN' for name in cookie_changes) and set(old)==set(new))
live=read(HERE/'cookie-live.json')['rows']
check('renewed CSRF secure session', any(c['name']=='XSRF-TOKEN' and c['secure'] and c['session'] for c in live))
check('installed exact APK', sha(installed) == sha(ordinary))
assets = []
with ZipFile(installed) as archive:
 names = [n for n in archive.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 check('fixture hooks absent', all(b'__B6_DEVICE_FIXTURE__' not in archive.read(n) and b'b6-reader-fixture.local' not in archive.read(n) for n in names))
 check('ordinary hostname', json.loads(archive.read('assets/capacitor.config.json')).get('server', {}).get('hostname', 'localhost') == 'localhost')
 for name in names:
  rel = name.removeprefix('assets/public/'); data = archive.read(name)
  native = ROOT / 'rora-frontend/android/app/src/main/assets/public' / rel
  dist = ROOT / 'rora-frontend/dist-mobile' / rel
  assets.append({'path': name, 'sha256': hashlib.sha256(data).hexdigest(), 'native': native.read_bytes() == data, 'vite': dist.read_bytes() == data if dist.is_file() else None})
 check('all synced assets equal', all(a['native'] and a['vite'] is not False for a in assets))
readback = read(HERE / 'ordinary-readback.json')
check('ordinary route and scale', readback['origin'] == 'https://localhost' and not readback['fixture'] and readback['scale'] == 1 and not readback['textAdjust'])
for kind in ['fixture', 'ordinary']:
 log = (HERE / (kind + '-final-build.txt')).read_text(encoding='utf-8-sig')
 check(kind + ': gate/build', all(s in log for s in ['9561/9561 passed', '18/18 checks passed', 'BUILD SUCCESSFUL']))
 check(kind + ': signer unchanged', '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (HERE / ('signer-' + kind + '.txt')).read_text(encoding='utf-8-sig'))
final = read(HERE / 'final-status.json')
check('launcher, keyboard closed, no lock/forward', not final['rora']['foreground'] and not final['screen']['keyboardShown'] and not final['forwards'] and not final['lock'])
result = {'source': SOURCE, 'cookieChanges': cookie_changes, 'fixtureSha256': sha(fixture), 'ordinarySha256': sha(ordinary), 'assets': assets, 'checks': checks, 'passed': sum(c['pass'] for c in checks), 'total': len(checks), 'failed': [c for c in checks if not c['pass']]}
(HERE / 'verification.json').write_text(json.dumps(result, indent=2)+'\n', encoding='utf-8')
print(json.dumps({k: result[k] for k in ['source', 'fixtureSha256', 'ordinarySha256', 'passed', 'total', 'failed']}))
raise SystemExit(bool(result['failed']))
