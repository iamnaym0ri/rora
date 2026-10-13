from pathlib import Path
import datetime
import json
import subprocess

EVIDENCE = Path(__file__).resolve().parent
PRIVATE = Path('/Users/josh/.cache/rora-ios-tooling/feed-batch1-r8-private')
DEVICE = '2DC98319-C439-5E32-8993-AB992FE43FB9'
APP = Path('/Users/josh/Projects/rora-ios-feed1-r8/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app')
boundary = json.loads((EVIDENCE / 'boundary-preflight.json').read_text())
stamp = datetime.datetime.fromisoformat(boundary['at'].replace('Z', '+00:00'))
assert (datetime.datetime.now(datetime.timezone.utc) - stamp).total_seconds() < 180, 'Boundary stale; inspect afresh'
assert boundary['account'] == 28 and boundary['meStatus'] == 200
assert boundary['durable']['matchesWorking'] and boundary['working']['journal']['actions'] == boundary['durable']['journal']['actions'] == 0
assert not boundary['activeIsEditable'] and not boundary['visibleDialogs']
assert not boundary['openingGate'] and not boundary['storageError']
assert len(boundary['diagnosticKeys']) <= 1 and all(key.startswith('__wi_') for key in boundary['diagnosticKeys'])
assert all(json.loads((EVIDENCE / 'signing-equivalence.json').read_text())['checks'].values())

def run(arguments, name):
    output = PRIVATE / (name + '.json')
    with (PRIVATE / (name + '.log')).open('w') as stream:
        subprocess.run(['xcrun', 'devicectl', 'device', *arguments[:2], '--device', DEVICE, '--timeout', '60', '--json-output', str(output), *arguments[2:]], stdout=stream, stderr=subprocess.STDOUT, check=True)
    return json.loads(output.read_text())

processes = run(['info', 'processes'], 'boundary-processes')['result']['runningProcesses']
owned = [process for process in processes if '/App.app/App' in process.get('executable', '')]
assert len(owned) == 1, 'Expected exactly the current Rora app process'
run(['process', 'terminate', '--pid', str(owned[0]['processIdentifier'])], 'previous-app-termination')

def snapshot(name):
    destination = PRIVATE / (name + '-webkit')
    assert not destination.exists()
    run(['copy', 'from', '--domain-type', 'appDataContainer', '--domain-identifier', 'com.rorasocial.app', '--source', 'Library/WebKit', '--destination', str(destination)], name + '-copy')
    output = EVIDENCE / (name + '-persisted.json')
    subprocess.run(['python3', str(EVIDENCE / 'inspect-persisted.py'), str(destination), str(output)], check=True)
    return json.loads(output.read_text())

before = snapshot('before-install')
assert before['pendingActions'] == 0 and before['hashes']['rora.recovery.v1'] == boundary['working']['hash']
assert {row['key'] for row in before['rows']} == {row['key'] for row in boundary['working']['journal']['rows']}
installed = run(['install', 'app', str(APP)], 'device-install')
after = snapshot('before-first-launch')
assert after['hashes'] == before['hashes'] and after['rows'] == before['rows'] and after['pendingActions'] == 0
launched = run(['process', 'launch', 'com.rorasocial.app'], 'first-r8-launch')
receipt = {'R': 'aa0044689e4a893eb059b29e0f032c54745fc98a', 'C': '3e4fb601cef7b55cd6be137a24e5f5ecf870a325',
           'installedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'inPlace': True,
           'uninstallOrStorageClear': False, 'liveBoundaryAtUtc': boundary['at'], 'account': boundary['account'],
           'draftRowsPreservedBeforeFirstLaunch': len(before['rows']), 'pendingActionsAtBoundary': before['pendingActions'],
           'allFiveTrackedStorageHashesEqualAcrossInstall': after['hashes'] == before['hashes'],
           'installResult': installed.get('result'), 'firstLaunchResult': launched.get('result'),
           'postLaunchPreflight': 'PENDING'}
(EVIDENCE / 'installation.json').write_text(json.dumps(receipt, indent=2) + '\n')
print('Exact R8 installed in place; all fresh boundary draft rows and storage hashes preserved before first launch', flush=True)
