"""Reconcile retained device evidence without contacting or modifying the phone."""
from pathlib import Path
import datetime
import json

base = Path(__file__).resolve().parent
def read(name):
    return json.loads((base / (name + '.json')).read_text())
def write(name, value):
    (base / (name + '.json')).write_text(json.dumps(value, indent=2) + '\n')

source = read('exact-source')
installation = read('installation')
boundary = read('boundary-preflight')
before = read('before-install-persisted')
before_launch = read('before-first-launch-persisted')
first = read('first-launch-preflight')
final = read('final-preflight')
assert installation['R'] == source['R'] == '718d27d625d889d4d29ff77396d7c0a43f892605'
assert installation['inPlace'] and not installation['uninstallOrStorageClear']
assert all(item['hashes'] == boundary['hashes'] for item in [before, before_launch, first, final])
assert before['rows'] == before_launch['rows']
assert before['durableSerializedRecordContainsExactWorkingJournal']
assert before_launch['durableSerializedRecordContainsExactWorkingJournal']
for snapshot in [boundary, first, final]:
    assert snapshot['account'] == 28 and snapshot['meStatus'] == 200
    assert snapshot['durable']['matchesWorking']
    assert snapshot['working']['journal']['rows'] == boundary['working']['journal']['rows']
    assert len(snapshot['working']['journal']['rows']) == 19
    assert snapshot['working']['journal']['actions'] == snapshot['durable']['journal']['actions'] == 0
    assert not snapshot['activeIsEditable'] and not snapshot['visibleDialogs']
    assert not snapshot['openingGate'] and not snapshot['storageError']
assert final['path'] == '/main/feed'
assert len(final['diagnosticKeys']) == 1 and final['diagnosticKeys'][0].startswith('__wi_')
assert before['pendingActions'] == before_launch['pendingActions'] == 0

session_before = read('session-before')['session']
session_after = read('session-after')['session']
stable = lambda rows: [{k: v for k, v in row.items() if k != 'expires'} for row in rows]
assert len(session_before) == len(session_after) == 1
assert stable(session_before) == stable(session_after)
assert all(read('signing-equivalence')['checks'].values())
preservation = {
    'pass': True, 'account': 28, 'draftReplyRows': 19, 'pendingActions': 0,
    'allFiveStorageHashesIdenticalAcrossFiveBoundaries': True,
    'workingAndDurableJournalMatch': True, 'allRowMetadataPreserved': True,
    'sessionValueAndSecurityAttributesPreserved': True,
    'rollingSessionExpiryChanged': session_before[0]['expires'] != session_after[0]['expires'],
    'rawDraftTextOrCookieValuesPublished': False,
    'freshBoundaryAt': boundary['at'], 'finalBoundaryAt': final['at'],
    'recoverySha256': boundary['working']['hash'],
    'note': '19 journal rows include empty drafts and reply metadata; not 19 nonempty composed messages. No synthetic pending operation was created.'
}
write('preservation', preservation)

web = read('installed-web')
assert web['R'] == source['R'] and web['filesChecked'] == 159 and web['allExact']
native = read('native-bridge')
assert native['methodRegistered'] and native['result']['noNetworkPath'] is False and native['elapsedMs'] < 1000
fixture = read('phone-service-fixture')
assert fixture['pass'] and fixture['fixtureCount'] == 1 and fixture['interceptionDisabledBeforeRetry']
assert [(row['method'], row['status']) for row in fixture['requests']] == [('GET', 503), ('GET', 200)]
assert fixture['modal']['kind'] == 'service' and fixture['modal']['face'] and fixture['modal']['focusInside']
assert fixture['modal']['title'] == 'Rora is temporarily unavailable'
assert all(button['height'] >= 44 for button in fixture['modal']['buttons'])
assert fixture['closed']['dialogs'] == fixture['closed']['inert'] == 0
assert fixture['recovered']['cards'] > 0 and fixture['recovered']['dialogs'] == fixture['recovered']['inert'] == 0
assert not fixture['recovered']['serviceNotice'] and not fixture['recovered']['horizontalOverflow']
assert fixture['Network.removeInterception'] == fixture['Network.disable'] == 'cleaned'
assert fixture['inspectorClosed']
normal = read('authenticated-path')
assert all(row['status'] == 200 for row in normal['results'])
assert normal['results'][0]['account'] == 28 and normal['results'][1]['acceptedAll']
assert normal['ui']['feedVisible'] and not normal['ui']['serviceModal'] and not normal['ui']['accountGate']
focus = read('focus-keyboard-check')
assert focus['focusInside'] and focus['closed']['openerLive'] and focus['closed']['focusReturned']
assert focus['closed']['dialogs'] == focus['closed']['inert'] == 0
app = read('device-app-identity')
for key in ['bundleIdentifier', 'bundleVersion', 'version']:
    assert app['before'][key] == app['after'][key]
assert app['after']['url'] == installation['installResult']['installedApplications'][0]['installationURL']
installation['postLaunchPreflight'] = 'PASS'
write('installation', installation)
write('verification', {
    'atUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'status': 'PASS_IPHONE_R11_INSTALLATION_PRESERVATION_AND_FOCUSED_PREFLIGHT',
    'R': source['R'], 'C': installation['C'], 'root': source['root'],
    'frontend': source['subtrees']['rora-frontend'], 'backend': source['subtrees']['backend-logic'],
    'preservation': preservation, 'installedWebFilesVerified': 159,
    'installedNativeNetworkBridge': 'PASS current real path, 9ms',
    'authenticatedMeLegalAndFeed': 'PASS',
    'localFeed503ModalAndReal200ReadRecovery': 'PASS',
    'searchLiveOpenerFocusAndIsolationCleanup': 'PASS inspector activation',
    'phoneReturnedOn': final['path'], 'ownerNaturalRecheckReady': True,
    'bothPhoneDeliveryCertified': False,
    'limits': [
        'Installed native executable was not extracted; signed supplied artifact, successful install receipt and all installed web bytes establish the delivery chain.',
        'Phone controls were inspector-activated, not trusted physical taps. Software keyboard did not open; keyboard, IME, VoiceOver and gesture behavior are not newly certified.',
        'Service fixture changed routes and removed its opener; Close left BODY focused. Live service-opener pointer restoration carries exact-source WebKit proof; physical Search live-opener restoration passed.',
        'Offline, uncertain, authentication, simultaneous-failure and interruption fixtures carry accepted source/browser evidence, not new physical fault simulation.',
        'Installed-byte inspector transport timed out after computation; retained completed result was recovered and its temporary slot removed.',
        'Redundant final interception-disable call returned RuntimeError; disable before retry succeeded, exact pattern removal and capture disable succeeded, and inspector closed.',
        'Android publication 11275a9d reports build only, safe stopping point pending; server must reconcile its later installation receipt independently.'
    ]
})
print('PASS: exact R11, preservation, installed bridge, authenticated Feed recovery and affected focus evidence reconciled')
