from pathlib import Path
import json, subprocess, datetime

here = Path(__file__).resolve().parent
root = here.parents[3]
R = 'fda3262a7a64dbc00c31d2a95097dd8f0ef8313e'
def read(name): return json.loads((here / name).read_bytes())
def git(*args): return subprocess.check_output(['git', *args], cwd=root)

publication = git('rev-parse', 'origin/server/feed-friends-r9').decode().strip()
control = json.loads(git('show', publication + ':docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json'))
assert control['R'] == R and not control['device_installation_hold'] and control['production_dependency_satisfied']
live = read('before-install.json')
first = read('initial-disk-boundary.json')
disk = read('install-disk-boundary.json')
assert not live.get('error') and live['identity'] == {'status': 200, 'accountId': 30}
assert not live['errors'] and live['session']['fingerprints']
safety = live['safety']
assert not safety['instrumentation'] and not safety['editorOpen'] and not safety['attachmentCount']
assert safety['fetchNative'] and safety['idbTransactionNative']
assert not any(row['length'] or row['focused'] for row in safety['visibleInputs'])
for state in [live['initial'], live['final']]:
    assert state['legacy']['rawSha256'] == state['durable']['data']['rawSha256'] == disk['durable']['data']['rawSha256'] == first['durable']['data']['rawSha256']
    assert state['legacy']['actionRows'] == state['durable']['data']['actionRows'] == 0
assert disk['status'] == 'PASS_STORED_STATE_LIVE_CHECK_REQUIRED' and disk['privateCopiesRemoved']
assert all(row['method'] in ['GET', 'OPTIONS'] or row['kind'] == 'push-lifecycle' for row in live['requests'])
assert not subprocess.check_output(['git', '-C', 'C:/rw/feedr9', 'status', '--porcelain']).strip()
assert subprocess.check_output(['git', '-C', 'C:/rw/feedr9', 'rev-parse', 'HEAD']).decode().strip() == R
adb = ['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', '-s', 'R5GL54K932P']
assert not subprocess.check_output(adb + ['forward', '--list']).strip()
focus = subprocess.check_output(adb + ['shell', 'dumpsys', 'window'], text=True)
assert any('mCurrentFocus=' in line and 'com.sec.android.app.launcher' in line for line in focus.splitlines())
record = {'status': 'PASS', 'atUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'R': R, 'serverPublication': publication, 'account': 30, 'sessionInspected': True,
    'draftRows': live['final']['durable']['data']['draftRows'], 'draftHashesMatchedFreshDiskAndLive': True,
    'pendingActions': 0, 'foreground': 'Android Home', 'initialSafeStop': 'Android Home before any foreground action',
    'ownerWalkthroughInterrupted': False, 'nativeSettingsChanged': False,
    'preservationBoundary': 'Fresh parked file read, acknowledged live read, then matching parked file reread; historical counts not used.'}
(here / 'installation-boundary.json').write_bytes((json.dumps(record, indent=2) + '\n').encode('utf-8'))
for name in ['server-candidate', 'server-candidate-control', 'coordinator-device-handoff']:
    (here / ('boundary-' + name + '.json')).write_bytes(git('show', publication + ':docs/mobile/product-readiness/c7-2026-10-08/' + name + '.json'))
print(json.dumps(record))
