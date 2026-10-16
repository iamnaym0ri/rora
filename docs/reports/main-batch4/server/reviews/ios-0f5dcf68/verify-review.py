"""Offline review of immutable iOS unit 5. No device, network or build commands.

Runs existing Node attachment tests only after matching their runtime inputs to
the reviewed commit. Writes receipts beside this script; never checks out iOS.
"""
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
import ast
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
SOURCE = '0f5dcf68bdade33fd6af723b69c52f285e0a6342'
PRIOR = 'a22849a500249081401b35e154734f5eca113d5e'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
SERVER = '99b30458b3574cf52412f2976a231bba22259b4c'
PREFIX = 'docs/reports/main-batch4/ios/unit-5-attachments/'

def run(args, data=None):
    return subprocess.check_output(args, cwd=ROOT, input=data)

def git(*args): return run(['git', *args])
def blob(path, commit=SOURCE): return git('show', commit + ':' + path)
def text(path): return blob(path).decode()
def sha(data): return hashlib.sha256(data).hexdigest()
def date(s): return datetime.fromisoformat(s.replace('Z', '+00:00'))

pins = {
    'docs/reports/main-batch4/ios/unit-5-attachments.md': '552151736cd7d6b3f1b342be5000027abf146911f5713496891f7085dbeac6de',
    PREFIX + 'evidence.json': '57f2177717d373b1ac65264bd5b94f10451a35b0f224c60cd3179d77bbed10c0',
    PREFIX + 'verification.json': 'e14ae448a49d59820de095dca1df2224982bd36bc21c5d61a68e158ae44d0dda',
    'docs/reports/main-batch4/index.md': '2eb26e5a9ec7412aa9fda3a43efbb5032347d0e6344fa656603d92d9a35a5a6e',
}
for path, digest in pins.items(): assert sha(blob(path)) == digest
e = json.loads(text(PREFIX + 'evidence.json'))
out = dict(reviewedSource=SOURCE, priorReviewedSource=PRIOR, baseline=R12,
           serverSourcePreserved=SERVER, atUtc=datetime.now(timezone.utc).isoformat(),
           method='Immutable Git/source review; sanitized native receipt consistency; existing isolated Node tests. No private raw receipt rehash, native pixel inspection or device action.',
           artifactHashes=pins)

git('merge-base', '--is-ancestor', R12, SOURCE)
git('merge-base', '--is-ancestor', PRIOR, SOURCE)
delta = git('diff', '--name-only', PRIOR, SOURCE).decode().splitlines()
paths = git('diff', '--name-only', R12, SOURCE).decode().splitlines()
assert len(delta) == 19 and len(paths) == 79
assert all(p.startswith('docs/reports/main-batch4/ios/') or p == 'docs/reports/main-batch4/index.md' for p in paths)
out['deltaPaths'] = delta
out['allChangedPaths'] = paths
out['trees'] = {}
for tree in ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra']:
    value = git('rev-parse', SOURCE + ':' + tree).decode().strip()
    assert value == git('rev-parse', R12 + ':' + tree).decode().strip()
    if tree in e['runtimeTrees']: assert value == e['runtimeTrees'][tree]
    out['trees'][tree] = value
out['preservedServerTrees'] = {}
for tree in out['trees']:
    value = git('rev-parse', SERVER + ':' + tree).decode().strip()
    assert value == git('rev-parse', 'HEAD:' + tree).decode().strip()
    out['preservedServerTrees'][tree] = value
assert out['preservedServerTrees']['backend-logic'] == '0a35cda367195c2df4b9fd131878f5b99168ceb0'
assert e['inputSource'] == PRIOR and e['installedR'] == R12
assert len(e['inputArtifactHashes']) == 3 and len(e['runtimeSourceHashes']) == 10
for path, digest in e['inputArtifactHashes'].items(): assert sha(blob(path, PRIOR)) == digest
for path, digest in e['runtimeSourceHashes'].items():
    assert sha(blob(path)) == digest == sha(blob(path, R12))
    assert sha((ROOT / path).read_bytes()) == digest
out['runtimeSourceHashes'] = e['runtimeSourceHashes']

actions = [json.loads(line) for line in text(PREFIX + 'actions.jsonl').splitlines()]
assert actions == e['actions'] and len(actions) == 43
by_name = {r['name']: r for r in actions}
assert len(by_name) == 43
counts = Counter(r['operation'] for r in actions)
assert counts == {'app-state': 1, 'screenshot': 11, 'inspect': 13, 'tap': 13, 'source': 5}
methods = {'app-state': 'native WebDriverAgent command', 'tap': 'native WebDriverAgent command',
           'screenshot': 'native capture', 'source': 'native accessibility tree', 'inspect': 'JavaScript inspection only'}
for i, row in enumerate(actions):
    assert row['exit'] == 0 and row['method'] == methods[row['operation']]
    assert len(row['result_sha256']) == 64 and int(row['result_sha256'], 16) >= 0
    if i: assert date(row['at']) > date(actions[i - 1]['at'])
out['commands'] = dict(count=43, operations=dict(counts), allExitZero=True, rawReceiptsRehashedHere=0)

snapshots = e['snapshots']
assert len(snapshots) == 8 and len(e['nativeControls']) == 5
for name, sample in {**snapshots, **e['nativeControls']}.items():
    assert sample['raw_sha256'] == by_name[name]['result_sha256']
for sample in snapshots.values():
    assert sample['scrollY'] == sample['offsetTop'] == 0
    assert sample['visualHeight'] == 896 and sample['activeEditable'] is False
    assert sample['entry'] == ['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
for name in ['empty-dm-composer', 'after-photo-cancel', 'after-files-cancel']:
    s = snapshots[name]
    assert s['path'] == '/main/messages' and s['inertCount'] == 0 and not s['dialogs']
    assert s['composer'] == dict(mode='main', canReply=True, canMedia=True, activeSending=False,
                                 canSend=False, textChars=0, files=[], cards=[])
    f, = s['fileInputs']
    assert f['multiple'] is True and f['selectedFiles'] == 0
    assert 'video/quicktime' in f['accept'] and '.pdf' not in f['accept']

def control_hit(action, sample, label):
    controls = [c for c in e['nativeControls'][sample]['controls'] if c['label'] == label and c['type'] == 'Button']
    assert len(controls) == 1
    x, y = map(float, by_name[action]['args'])
    r = controls[0]['rect']
    assert r['x'] < x < r['x'] + r['width'] and r['y'] < y < r['y'] + r['height']

for args in [('open-photo-library', 'attach-menu-tree', 'Photo Library'),
             ('cancel-photo-library', 'photo-library-tree', 'Cancel'),
             ('open-files-picker', 'attach-menu-second-tree', 'Choose Files'),
             ('cancel-files-picker', 'files-picker-tree', 'Cancel')]: control_hit(*args)
assert 'Show Selected (2)' in [c['label'] for c in e['nativeControls']['photo-two-selected-tree']['controls']]
assert by_name['picker-select-image-one']['args'] == ['346', '360']
assert by_name['picker-select-image-two']['args'] == ['70', '495']
for trigger, result in [('open-existing-dm', 'empty-dm-composer'),
                        ('picker-select-image-two', 'photo-two-selected-tree'),
                        ('cancel-photo-library', 'after-photo-cancel'),
                        ('cancel-files-picker', 'after-files-cancel'),
                        ('close-feed-timeout-notice', 'closed-notice-feed-state')]:
    a, b = actions.index(by_name[trigger]), actions.index(by_name[result])
    assert a < b and all(r['operation'] in ['inspect', 'screenshot', 'source'] for r in actions[a+1:b])
out['picker'] = dict(twoSelectionsReportedByNativeAX=True, fourMenuCancelCoordinatesMatch=True,
                     selectedAssetsImported=False, emptyComposerRestoredAfterEachCancel=True,
                     tileMediaType='iMac private pixel attestation; sanitized controls show selection count only')

preservation = e['preservation']
for phase, command in [('before', 'before-preservation'), ('interim', 'final-preservation'), ('after', 'returned-preservation')]:
    p = preservation[phase]
    assert p['raw_sha256'] == by_name[command]['result_sha256']
    assert p['account'] == 28 and p['meStatus'] == 200 and p['byType'] == {'draft': 24}
    assert len(p['rowValueHashes']) == 24 and len(p['hashes']) == 5
    assert p['rowValueHashes'] == preservation['before']['rowValueHashes']
    assert p['hashes'] == preservation['before']['hashes']
    assert p['actions'] == p['mutations'] == 0 and not p['unknownTypes'] and p['durableMatchesWorking']
    assert p['entries'] == ['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
assert snapshots['settled-feed-state']['dialogs'] and snapshots['settled-feed-state']['inertCount'] == 2
for s in [snapshots['closed-notice-feed-state'], e['cleanup']]:
    assert s['path'] == '/main/feed' and s['scrollY'] == s['offsetTop'] == s['inertCount'] == 0
    assert s['visualHeight'] == 896 and s['activeEditable'] is False and not s['dialogs']
assert not e['cleanup']['settledDiagnostics']
assert e['lockRelease'] == json.loads(text(PREFIX + 'lock-release.json')) == {'ok': True, 'holder': None}
out['preservation'] = dict(sanitizedPublicDigestLinks=16, account=28, draftValueHashesEqual=24,
                           wholeStorageHashesEqual=5, samples=3, pendingActions=0, pendingMutations=0,
                           durableMatchesWorking=True, cleanupSummary='Feed, document/visual offset0, no focused editable/dialog/inert/settled-diagnostic residue',
                           lockRelease='Published null-holder receipt; not a fresh server device query',
                           feedContent='Read timeout remains unresolved; geometry restoration does not prove loaded Feed')

unit_paths = git('ls-tree', '-r', '--name-only', SOURCE, PREFIX).decode().splitlines()
assert not any('/private/' in p or p.endswith('.png') or p.endswith('-result.json') for p in unit_paths)
assert len(e['captures']) == 11
for capture in e['captures']:
    assert capture['published'] is False and len(capture['sha256']) == 64
    assert int(capture['sha256'], 16) >= 0 and capture['localFile'] == 'private/' + capture['name'] + '.png'
    assert by_name[capture['name']]['operation'] == 'screenshot'
out['privateEvidence'] = dict(pngDigestDeclarations=11, nativeTrees=5, bytesAvailableHere=False, pixelsInspectedHere=False)

for path, digest in e['offlineReceiptHashes'].items(): assert sha(blob(PREFIX + path)) == digest
published = json.loads(text(PREFIX + 'verification.json'))
assert published['local']['pass'] and published['published']['pass']
ast.parse(text(PREFIX + 'verify-evidence.py'))
run(['node', '--input-type=module', '--check'], blob(PREFIX + 'inspect-drafts.mjs'))
probe_sources = [text(PREFIX + name) for name in ['surface-snapshot.js', 'settled-cleanup.js']]
run(['node', '--input-type=module', '-e',
     "import fs from 'node:fs'; const A=Object.getPrototypeOf(async function(){}).constructor; JSON.parse(fs.readFileSync(0,'utf8')).forEach(s=>new A(s));"],
    json.dumps(probe_sources).encode())
out['syntaxOnly'] = dict(javascriptProbes=2, pythonVerifier=1, diagnosticModule=1, probesExecuted=False)
for name in ['drive.py', 'preservation.js']:
    path = 'docs/reports/main-batch4/ios/unit-1-native/' + name
    assert blob(path) == blob(path, PRIOR)

# These existing tests and diagnostics allocate only tiny synthetic Files.
tap = run(['node', '--test', '--test-reporter=tap', 'rora-frontend/src/main/contracts/attachmentTypes.test.mjs'])
assert b'# tests 9\n' in tap and b'# pass 9\n' in tap and b'# fail 0\n' in tap
(HERE / 'attachment-contract-tests.txt').write_bytes(tap)
draft_bytes = run(['node', '--input-type=module'], blob(PREFIX + 'inspect-drafts.mjs'))
draft = json.loads(draft_bytes)
assert draft == json.loads(text(PREFIX + 'draft-inspection.json'))
assert draft['pass'] and draft['count'] == 8 and draft['source'] == R12
(HERE / 'draft-inspection.json').write_bytes(draft_bytes)
out['independentTests'] = dict(node=run(['node', '--version']).decode().strip(), attachmentContractTests=9,
                               exactSourceDraftChecks=8, passed=True, mediaDecoded=False, nativePreviewTested=False,
                               receiptHashes={name: sha((HERE / name).read_bytes()) for name in ['attachment-contract-tests.txt', 'draft-inspection.json']})

carried = ['docs/reports/main-batch4/ios/unit-2-create.md',
           'docs/reports/main-batch4/ios/unit-2-create/evidence.json',
           'docs/reports/main-batch4/ios/unit-2-create/captures/create-description-multiline-settled.png']
for path in carried:
    assert blob(path) == blob(path, PRIOR) == blob(path, '2e6d1d4646036e1a7e240c33176f8623a385a93c')
assert 'Settled header compensates' in text('docs/reports/main-batch4/index.md')
out['carriedFinding'] = dict(id='B4-IOS-R1', status='still open in exact reviewed source',
                             unchangedFiles={path: sha(blob(path)) for path in carried})
out['limits'] = [
    'Public digest consistency is not independent raw receipt/storage or image rehash.',
    'Two picker selections were cancelled before import; no delivered File objects, count clipping or selected previews tested.',
    'Nonempty cancellation, multivideo, Channel Hub, filename roundtrip, 50 MB layers, processing/memory and durable selected bytes remain open.',
    'No fresh installed binary rehash, server device replay, candidate/native fix or owner acceptance.',
    'Intervening iMac backend review is preserved; this evidence review does not recertify its backend claims.',
]
out['mechanicalChecksPassed'] = True
out['disposition'] = 'changes-required solely for carried B4-IOS-R1; unit5 findings supported within published evidence limits'
(HERE / 'verification.json').write_text(json.dumps(out, indent=2) + '\n')
print(json.dumps(dict(source=SOURCE, artifacts=4, deltaPaths=19, allPaths=79, commands=43, snapshots=8,
                     publicDigestLinks=16, privatePngHashes=11, privatePngBytesRechecked=0,
                     attachmentContractTests=9, draftChecks=8, mechanicalChecksPassed=True, disposition=out['disposition'])))
