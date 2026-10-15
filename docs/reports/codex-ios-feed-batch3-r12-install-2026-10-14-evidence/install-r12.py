from pathlib import Path
import datetime
import json
import subprocess

EVIDENCE = Path(__file__).resolve().parent
PRIVATE = Path('/Users/josh/.cache/rora-ios-tooling/feed3-r12-private')
DEVICE = '2DC98319-C439-5E32-8993-AB992FE43FB9'
APP = Path('/Users/josh/Projects/rora-ios-feed3-r12/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app')
safe_stop = json.loads((EVIDENCE / 'safe-stopping-point.json').read_text())
assert safe_stop['confirmedAvailable'] is True, 'Fresh owner/coordinator stopping point required'
stop_stamp = datetime.datetime.fromisoformat(safe_stop['recordedAtUtc'].replace('Z', '+00:00'))
assert (datetime.datetime.now(datetime.timezone.utc)-stop_stamp).total_seconds() < 3600, 'Safe stop must be fresh for this build and not superseded by owner use'
boundary = json.loads((EVIDENCE / 'boundary-preflight.json').read_text())
stamp = datetime.datetime.fromisoformat(boundary['at'].replace('Z', '+00:00'))
assert (datetime.datetime.now(datetime.timezone.utc) - stamp).total_seconds() < 180, 'Boundary stale; inspect afresh'
assert boundary['account'] is not None and boundary['meStatus'] == 200, 'Fresh authenticated account required; never switch to a historical account'
assert boundary['origin'] == 'capacitor://app.rorasocial.com' and boundary['visibility'] == 'visible'
assert boundary['durable']['matchesWorking']
# This is a measured quiescence guard, not a historical zero-pending assumption.
# If real pending work exists, inspect it and coordinate a safe boundary without clearing it.
assert boundary['working']['journal']['actions'] == boundary['durable']['journal']['actions'] == 0, 'Current pending work needs explicit preservation/quiescence assessment'
assert boundary['working']['journal']['mutations'] == boundary['durable']['journal']['mutations'] == 0, 'Pending mutation needs explicit quiescence assessment'
assert not boundary['working']['journal']['unknownTypes'] and not boundary['durable']['journal']['unknownTypes']
preinstall = json.loads((EVIDENCE / 'preinstall-api.json').read_text())
assert preinstall['pass'] and preinstall['journalUnchanged'] and preinstall['account'] == boundary['account'], 'Preserved-session dependency gate failed'
assert json.loads((EVIDENCE / 'installed-before-verified.json').read_text())['matchesR11'], 'Actual baseline source not verified'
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
from urllib.parse import urlparse, unquote
registered = json.loads((EVIDENCE / 'device-app-identity.json').read_text())['before']
expected_executable = str(Path(unquote(urlparse(registered['url']).path)) / 'App')
owned = [process for process in processes if unquote(urlparse(process.get('executable', '')).path) == expected_executable]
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
assert before['pendingMutations'] == 0 and not before['unknownTypes']
assert before['pendingActions'] == 0 and before['hashes']['rora.recovery.v1'] == boundary['working']['hash']
assert {row['key'] for row in before['rows']} == {row['key'] for row in boundary['working']['journal']['rows']}
installed = run(['install', 'app', str(APP)], 'device-install')
after = snapshot('before-first-launch')
assert after['hashes'] == before['hashes'] and after['rows'] == before['rows'] and after['pendingActions'] == 0 and after['pendingMutations'] == 0 and not after['unknownTypes']
launched = run(['process', 'launch', 'com.rorasocial.app'], 'first-r12-launch')
receipt = {'R': '8de78a8b100e91055ed02401c9864bdb53af21c2', 'C': '5d8e78da4ccc2918678b1d188a42be6913d9bd04',
           'installedAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'inPlace': True,
           'uninstallOrStorageClear': False, 'safeStoppingPoint': safe_stop, 'liveBoundaryAtUtc': boundary['at'], 'account': boundary['account'],
           'draftRowsPreservedBeforeFirstLaunch': len(before['rows']), 'pendingActionsAtBoundary': before['pendingActions'], 'pendingMutationsAtBoundary': before['pendingMutations'],
           'allFiveTrackedStorageHashesEqualAcrossInstall': after['hashes'] == before['hashes'],
           'installResult': installed.get('result'), 'firstLaunchResult': launched.get('result'),
           'postLaunchPreflight': 'PENDING'}
(EVIDENCE / 'installation.json').write_text(json.dumps(receipt, indent=2) + '\n')
print('Exact R12 installed in place; all fresh boundary draft rows and storage hashes preserved before first launch', flush=True)
