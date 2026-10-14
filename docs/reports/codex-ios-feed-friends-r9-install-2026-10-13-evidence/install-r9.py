from pathlib import Path
import datetime
import json
import subprocess

EVIDENCE = Path(__file__).resolve().parent
PRIVATE = Path('/Users/josh/.cache/rora-ios-tooling/feed-friends-r9-private')
DEVICE = '2DC98319-C439-5E32-8993-AB992FE43FB9'
APP = Path('/Users/josh/Projects/rora-ios-feed1-r9/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app')
safe_stop = json.loads((EVIDENCE / 'safe-stopping-point.json').read_text())
assert safe_stop['confirmedAvailable'] is True, 'Fresh owner/coordinator stopping point required'
boundary = json.loads((EVIDENCE / 'boundary-preflight.json').read_text())
stamp = datetime.datetime.fromisoformat(boundary['at'].replace('Z', '+00:00'))
assert (datetime.datetime.now(datetime.timezone.utc) - stamp).total_seconds() < 180, 'Boundary stale; inspect afresh'
assert boundary['account'] == 28 and boundary['meStatus'] == 200
assert boundary['durable']['matchesWorking']
# This is a measured quiescence guard, not a historical zero-pending assumption.
# If real pending work exists, inspect it and coordinate a safe boundary without clearing it.
assert boundary['working']['journal']['actions'] == boundary['durable']['journal']['actions'] == 0, 'Current pending work needs explicit preservation/quiescence assessment'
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
launched = run(['process', 'launch', 'com.rorasocial.app'], 'first-r9-launch')
receipt = {'R': 'fda3262a7a64dbc00c31d2a95097dd8f0ef8313e', 'C': '87a255e536564adf9e940507ee41c2d2921d4b18',
           'installedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'inPlace': True,
           'uninstallOrStorageClear': False, 'safeStoppingPoint': safe_stop, 'liveBoundaryAtUtc': boundary['at'], 'account': boundary['account'],
           'draftRowsPreservedBeforeFirstLaunch': len(before['rows']), 'pendingActionsAtBoundary': before['pendingActions'],
           'allFiveTrackedStorageHashesEqualAcrossInstall': after['hashes'] == before['hashes'],
           'installResult': installed.get('result'), 'firstLaunchResult': launched.get('result'),
           'postLaunchPreflight': 'PENDING'}
(EVIDENCE / 'installation.json').write_text(json.dumps(receipt, indent=2) + '\n')
print('Exact R9 installed in place; all fresh boundary draft rows and storage hashes preserved before first launch', flush=True)
