"""Offline receipt verification. Never connects to a phone or production."""
import hashlib
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[5]
SOURCE = '24b80d3c5e0cbe95e857c0a1c70c352a0f06bf8c'
DELIVERY_SOURCE = '68492bf30bf8ae9794ee279d001b6ce4027d776d'
FIXTURE = '2ab77d4250a84c149d56faf80d16d9f9234c2c707dfd365dcd93e519c21334c3'
ROOM_SOURCE = '868e1f340676543c079c13936cac5636e4f40b79'
ROOM_FIXTURE = '8119efa117376982efa5c08bebc39fec6a4f646543cfb9a3b5be388bf67dac8e'
checks = []
def check(name, passed):
    checks.append({'name': name, 'pass': bool(passed)})
def read(name):
    return json.loads((HERE / name).read_text(encoding='utf-8-sig'))
def sha(data):
    return hashlib.sha256(data).hexdigest()
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT).decode().strip()

bindings = [json.loads(line) for line in (HERE / 'phone-events.jsonl').read_text(encoding='utf-8').splitlines() if '"source-binding"' in line]
matrix = []
for layout in ['reading_room', 'broadsheet']:
    for palette in ['daylight', 'night']:
        for scale in ['100', '200']:
            prefix = f'{layout}-{palette}-{scale}'
            journey = read(prefix + '-journey.json')
            # Final capture file times must follow the final artifact's start.
            expected_source = ROOM_SOURCE if layout == 'reading_room' else SOURCE
            expected_fixture = ROOM_FIXTURE if layout == 'reading_room' else FIXTURE
            starts = [b for b in bindings if b['palette'] == palette and b['scale'] == scale and b['source'] == expected_source and b['fixtureSha256'] == expected_fixture]
            check(prefix + ': exact source/artifact binding exists', bool(starts))
            check(prefix + ': Menu exit', journey['menuExit']['route'].startswith('/main/'))
            check(prefix + ': hardware root exit', journey['hardwareExit']['route'].startswith('/main/'))
            check(prefix + ': shelf restored', layout != 'reading_room' or abs(journey['shelfBefore'] - journey['shelfAfter']) <= 1)
            probe = read(prefix + f'-scale-{scale}.json')
            check(prefix + ': isolated scale', probe['origin'] == 'https://b6-reader-fixture.local' and probe['measuredPx'] == int(scale) * .16 and probe['viewport']['scale'] == 1 and not probe['systemSettingsChanged'])
            restored = read(prefix + '-scale-restore.json')
            check(prefix + ': scale cleared', all(not v for _, v in restored['properties']))
            minimum = 100
            roles = boxes = 0
            inactive = []
            fields = []
            names = [r['name'] for r in journey['results']]
            check(prefix + ': expected captures', len(names) == (10 if layout == 'reading_room' else 11))
            for result in journey['results']:
                name = prefix + '-' + result['name']
                check(name + ': screenshot', (HERE / (name + '.png')).is_file())
                check(name + ': contained and outer held', not result['failures'] and result['outer'] == 0)
                check(name + ': no unsampled text background', not result['contrast']['unsupported'])
                enabled = [r for r in result['contrast']['rows'] if not r['disabled']]
                check(name + ': enabled body contrast', all(r['ratio'] >= 4.5 for r in enabled))
                roles += len(enabled)
                boxes += len(result['rows'])
                minimum = min(minimum, *[r['ratio'] for r in enabled])
                inactive += [{'surface': result['name'], 'text': r['text'], 'ratio': r['ratio']} for r in result['contrast']['failures'] if r['disabled']]
                if 'keyboard' in result['name']:
                    check(name + ': native keyboard visible', result['viewport']['keyboardCover'] > 100)
                    check(name + ': field above keyboard', result['field']['bottom'] <= result['viewport']['visible'] + 2)
                    fields.append({'surface': result['name'], 'bottom': result['field']['bottom'], 'visible': result['viewport']['visible']})
                if result['name'] == 'work-title':
                    check(name + ': intended start', result['scroll'] <= 2)
            matrix.append({'layout': layout, 'palette': palette, 'scale': int(scale), 'source': expected_source, 'fixtureSha256': expected_fixture, 'captures': len(names), 'boxes': boxes, 'enabledRoles': roles, 'minContrast': minimum, 'inactiveExemptions': inactive, 'fields': fields, 'shelfBefore': journey['shelfBefore'], 'shelfAfter': journey['shelfAfter']})

polish = []
for palette in ['daylight', 'night']:
    for scale in ['100', '200']:
        prefix = f'polish-reading_room-{palette}-{scale}'
        receipt = read(prefix + '-receipt.json')
        check(prefix + ': source/artifact', receipt['source'] == SOURCE and receipt['fixtureSha256'] == FIXTURE)
        check(prefix + ': ordinals', all(r['height'] <= r['lineHeight'] + 1 and r['right'] < r['labelLeft'] for r in receipt['ordinals']))
        check(prefix + ': exit', receipt['finish']['route'].startswith('/main/'))
        for r in receipt['results']:
            check(prefix + '-' + r['name'] + ': contained', not r['failures'] and r['outer'] == 0)
            check(prefix + '-' + r['name'] + ': contrast', all(t['ratio'] >= 4.5 or t['disabled'] for t in r['contrast']['rows']))
            check(prefix + '-' + r['name'] + ': screenshot', (HERE / (prefix + '-' + r['name'] + '.png')).is_file())
        polish.append({'palette': palette, 'scale': int(scale), 'captures': len(receipt['results']), 'ordinals': receipt['ordinals']})

topic_proof = []
topic_fixture = sha((ROOT / 'output/b6-unit-b-fixture.apk').read_bytes())
for palette in ['daylight', 'night']:
    for scale in ['100', '200']:
        prefix = f'topics-broadsheet-{palette}-{scale}'
        receipt = read(prefix + '-receipt.json')
        check(prefix + ': exact final source', receipt['source'] == DELIVERY_SOURCE and receipt['fixtureSha256'] == topic_fixture)
        check(prefix + ': modest corners', receipt['geometry']['radius'] == '12px')
        for r in receipt['results']:
            check(prefix + ': bounds/contrast', not r['failures'] and r['outer'] == 0 and all(t['ratio'] >= 4.5 or t['disabled'] for t in r['contrast']['rows']))
        check(prefix + ': capture and exit', (HERE / (prefix + '-filters.png')).is_file() and receipt['finish']['route'].startswith('/main/'))
        topic_proof.append({'palette': palette, 'scale': int(scale), 'geometry': receipt['geometry']})

before, after = read('before.json'), read('after.json')
for key in ['accountIds', 'journalHash', 'rows', 'localStorage']:
    check('preservation ' + key, before[key] == after[key])
live_cookies = read('cookie-live.json')['rows']
retained_cookies = [c for c in before['cookies'] if c['name'] != 'XSRF-TOKEN']
check('retained persistent/session identity cookie hashes', all(c in after['cookies'] for c in retained_cookies))
check('live sign-in unchanged', any(c['name'] == 'connect.sid' and any(b['name'] == c['name'] and b['hash'] == c['hash'] for b in before['cookies']) for c in live_cookies))
check('live CSRF token secure after ordinary restoration', any(c['name'] == 'XSRF-TOKEN' and c['secure'] and c['session'] for c in live_cookies))
check('account30/12drafts/0actions', after['accountIds'] == ['30'] and len([r for r in after['rows'] if r['type'] == 'draft']) == 12 and not [r for r in after['rows'] if r['type'] == 'action'])
ordinary = ROOT / 'output/b6-unit-b-ordinary.apk'
installed = ROOT / 'output/b6-unit-c-installed.apk'
check('installed APK exact', sha(ordinary.read_bytes()) == sha(installed.read_bytes()))
assets = []
with ZipFile(ordinary) as archive:
    config = json.loads(archive.read('assets/capacitor.config.json'))
    check('ordinary hostname', config['server']['hostname'] == 'localhost')
    markers = []
    for path in archive.namelist():
        if not path.startswith('assets/public/') or path.endswith('/'):
            continue
        data = archive.read(path)
        relative = path.removeprefix('assets/public/')
        native = ROOT / 'rora-frontend/android/app/src/main/assets/public' / relative
        dist = ROOT / 'rora-frontend/dist-mobile' / relative
        if path.endswith(('.js', '.html')) and any(m in data for m in [b'b6-reader-fixture.local', b'Advance fixture time 28 minutes', b'__B6_DEVICE_FIXTURE__']):
            markers.append(path)
        assets.append({'path': path, 'sha256': sha(data), 'matchesNative': native.is_file() and data == native.read_bytes(), 'matchesDist': data == dist.read_bytes() if dist.is_file() else None})
    check('fixture hooks absent', not markers)
    check('all packaged assets match synced source', all(a['matchesNative'] for a in assets))
    check('all Vite assets match', all(a['matchesDist'] is not False for a in assets))
    check('only Capacitor generated files outside dist', [a['path'] for a in assets if a['matchesDist'] is None] == ['assets/public/cordova.js', 'assets/public/cordova_plugins.js'])
final = read('ordinary-readback.json')
check('ordinary origin and no fixture/scale', final['origin'] == 'https://localhost' and not final['fixture'] and final['scale'] == 1 and not final['textAdjust'])
cleanup = read('cleanup-status.json')
check('cleanup', not cleanup['forwards'] and not cleanup['lock'] and not cleanup['screen']['keyboardShown'] and not cleanup['rora']['foreground'])
for name in ['fixture-build-final-topics.txt', 'ordinary-build-final-topics.txt']:
    log = (HERE / name).read_text(encoding='utf-8-sig')
    check(name + ': mandatory gate', '9568/9568 passed' in log and 'BUILD SUCCESSFUL' in log)
for name in ['signer-ordinary.txt', 'signer-fixture.txt']:
    check(name + ': retained signer', '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (HERE / name).read_text(encoding='utf-8-sig'))
check('native unchanged', git('rev-parse', SOURCE + ':rora-frontend/android') == git('rev-parse', 'd7e98c0f:rora-frontend/android') and git('rev-parse', SOURCE + ':rora-frontend/ios') == git('rev-parse', 'd7e98c0f:rora-frontend/ios'))
result = {'source': DELIVERY_SOURCE, 'server': 'ad661a16398d68ed4161e6e840d2ce7a45274da5', 'unitBReview': 'd04facd092557ac0294d73f64e8a9ce9c87196a9', 'trees': {p: git('rev-parse', DELIVERY_SOURCE + ':' + p) for p in ['rora-frontend', 'rora-frontend/src', 'rora-frontend/android', 'rora-frontend/ios', 'backend-logic', 'shared', 'rora-admin-portal']}, 'artifacts': {'fixtureSha256': topic_fixture, 'matrixFixtureSha256': FIXTURE, 'roomFixtureSha256': ROOM_FIXTURE, 'ordinarySha256': sha(ordinary.read_bytes()), 'installedSha256': sha(installed.read_bytes())}, 'matrix': matrix, 'finalPolish': polish, 'finalTopics': topic_proof, 'assets': assets, 'preservation': {'before': before['at'], 'after': after['at'], 'account': 30, 'drafts': 12, 'actions': 0, 'journalHash': after['journalHash'], 'cookieStoreBytesEqual': before['cookieStoreHash'] == after['cookieStoreHash']}, 'checks': checks, 'passed': sum(c['pass'] for c in checks), 'total': len(checks), 'limitations': ['A16 component of P2 only; Unit C iPhone review pending', 'Isolated CSS text scale, not OS font settings', 'No real mutation or elapsed background lifecycle proof', 'V1/unbound editing and native Studio/creator input proof remain']}
(HERE / 'verification.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
print(json.dumps({'passed': result['passed'], 'total': result['total'], 'failures': [c for c in checks if not c['pass']]}))
raise SystemExit(0 if all(c['pass'] for c in checks) else 1)
