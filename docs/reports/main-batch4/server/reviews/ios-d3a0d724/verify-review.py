"""Offline re-review of the exact B4-IOS-R1 correction and retained evidence.

Uses Git objects and the installed Sharp decoder. No device or production IO.
Only this review's verification receipt is written.
"""
from pathlib import Path
from datetime import datetime, timezone
import ast
import base64
import hashlib
import json
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
SOURCE = 'd3a0d724f4cd57ed95fe189487e43922aed11acb'
PRIOR = 'c7f8c0083a92f913e429f1255f753ab01fb68b4d'
BASE = '7aadf923896521ce29d0410f23893ed5f82bd4ea'
REVIEW = 'a2ee86a498e3c7b47bbf8854397dcb4a28626d37'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
PREFIX = 'docs/reports/main-batch4/'
UNIT = PREFIX + 'ios/unit-2-create/'
CORRECTION = PREFIX + 'ios/review-corrections/b4-ios-r1/'
PINS = {
    PREFIX + 'ios/review-corrections/b4-ios-r1.md': '9e42eef4f5c0e666ce9cf2c40a849c22999da0536b5cf97d3769c81c046a8a5f',
    CORRECTION + 'verification.json': '187c54895f9e60e1154ed34b88ff6d76a5fe4c71243501423eb0cb09e5af587d',
    PREFIX + 'ios/unit-2-create.md': 'ca78320f9f6f335eec9d5bbada10580f16aabe4e72d63ec5cf9b3b3ed14386ac',
    UNIT + 'evidence.json': 'e7450517f1620b5d4bfc8f281615ba72021df80491d020628264c29524c06cbd',
    PREFIX + 'index.md': '7e6caa52f2732f093bec11a33c0f1b2ecc611af7cecd13c47077505a61229bdc',
}
def run(args, data=None): return subprocess.check_output(args, cwd=ROOT, input=data)
def git(*args): return run(['git', *args])
def blob(path, commit=SOURCE): return git('show', commit + ':' + path)
def txt(path, commit=SOURCE): return blob(path, commit).decode()
def obj(path, commit=SOURCE): return json.loads(blob(path, commit))
def sha(data): return hashlib.sha256(data).hexdigest()

for path, expected in PINS.items(): assert sha(blob(path)) == expected, path
for ancestor in [R12, PRIOR, BASE]: git('merge-base', '--is-ancestor', ancestor, SOURCE)
receipt = obj(CORRECTION + 'verification.json')
assert receipt['reviewCommit'] == REVIEW and receipt['reviewedSource'] == PRIOR and receipt['sourceBase'] == BASE
assert len(receipt['reviewArtifactHashes']) == 5
for path, expected in receipt['reviewArtifactHashes'].items(): assert sha(blob(PREFIX + path, REVIEW)) == expected
delta = git('diff', '--name-only', BASE, SOURCE).decode().splitlines()
since_prior = git('diff', '--name-only', PRIOR, SOURCE).decode().splitlines()
all_paths = git('diff', '--name-only', R12, SOURCE).decode().splitlines()
assert len(delta) == 7 and len(since_prior) == 23
assert all(path.startswith(PREFIX + 'ios/') or path == PREFIX + 'index.md' for path in all_paths)
assert set(delta) == {PREFIX + 'index.md', PREFIX + 'ios/unit-2-create.md', UNIT + 'evidence.json', UNIT + 'verify-evidence.py', PREFIX + 'ios/review-corrections/b4-ios-r1.md', CORRECTION + 'verification.json', CORRECTION + 'verify-correction.py'}
trees = {}
for path in ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra', 'embed-worker']:
    trees[path] = git('rev-parse', SOURCE + ':' + path).decode().strip()
    assert trees[path] == git('rev-parse', R12 + ':' + path).decode().strip()

old, new = obj(UNIT + 'evidence.json', PRIOR), obj(UNIT + 'evidence.json')
assert set(new) - set(old) == {'headerPaintReview'} and set(old) - set(new) == set()
for key in old:
    if key not in ['captures', 'limitations']: assert old[key] == new[key], key
assert old['limitations'][1:] == new['limitations'][1:]
assert len(old['captures']) == len(new['captures']) == 4
decoder = """
import fs from 'node:fs';import {createRequire} from 'node:module';
const sharp=createRequire(process.cwd()+'/backend-logic/package.json')('sharp');
const input=Buffer.from(fs.readFileSync(0,'utf8'),'base64');
const meta=await sharp(input,{failOn:'warning'}).metadata();
const {data,info}=await sharp(input,{failOn:'warning'}).raw().toBuffer({resolveWithObject:true});
process.stdout.write(JSON.stringify({format:meta.format,width:info.width,height:info.height,channels:info.channels,decodedBytes:data.length,decoder:sharp.versions.sharp}));
"""
captures = []
for original, corrected in zip(old['captures'], new['captures']):
    assert {k: v for k, v in corrected.items() if k != 'caption'} == original
    path = UNIT + corrected['file']; raw = blob(path)
    assert raw == blob(path, PRIOR) == blob(path, '2e6d1d4646036e1a7e240c33176f8623a385a93c')
    assert sha(raw) == corrected['sha256']
    decoded = json.loads(run(['node', '--input-type=module', '-e', decoder], base64.b64encode(raw)))
    assert decoded['format'] == 'png' and [decoded['width'], decoded['height']] == corrected['pixels'] == [828, 1792]
    assert decoded['decodedBytes'] == decoded['width'] * decoded['height'] * decoded['channels']
    captures.append({'path': path, 'sha256': sha(raw), 'caption': corrected['caption'], **decoded})

raw_actions = blob(UNIT + 'actions.jsonl')
assert raw_actions == blob(UNIT + 'actions.jsonl', PRIOR)
actions = [json.loads(line) for line in raw_actions.splitlines()]
by = {a['name']: a for a in actions}
assert len(actions) == len(by) == 57 and all(a['exit'] == 0 for a in actions)
assert len(new['snapshots']) == 16
start, delayed, later = [actions.index(by[name]) for name in ['extend-description-probe', 'create-description-multiline-settled', 'create-user-scroll']]
assert [a['operation'] for a in actions[start+1:delayed]] == ['screenshot', 'inspect']
interval = (datetime.fromisoformat(by['create-description-multiline-settled']['at']) - datetime.fromisoformat(by['extend-description-probe']['at'])).total_seconds()
assert interval == 46.482732
paint = new['headerPaintReview']
assert paint['finding'] == 'B4-IOS-R1' and paint['reviewCommit'] == REVIEW and paint['receiptIntervalSeconds'] == interval
assert paint['interveningOperations'] == [a['name'] for a in actions[start+1:delayed]]
for key, name in [('lastMultilineTypingReceipt', 'extend-description-probe'), ('delayedCaptureReceipt', 'create-description-multiline-settled'), ('axReceipt', 'create-description-multiline-ax'), ('laterVisibleCaptureReceipt', 'create-user-scroll')]: assert paint[key] == by[name]['at']
inputs = [a['name'] for a in actions[delayed+1:later] if a['operation'] in ['tap', 'type', 'swipe']]
assert paint['interveningInputBeforeLaterVisibleCapture'] == inputs == ['clear-description-probe', 'description-keyboard-done', 'description-reopen-keyboard', 'description-user-scroll']
assert receipt['typingToDelayedCaptureReceiptSeconds'] == interval and receipt['headerPaintCandidateAcceptance'] == 'open' and not receipt['freshDeviceObservation']
report, index = txt(PREFIX + 'ios/unit-2-create.md'), txt(PREFIX + 'index.md')
assert 'Settled header compensates' not in index
assert 'is visible in settled captures' not in report and 'settled header is visible' not in txt(UNIT + 'evidence.json')
assert 'Candidate header painting stays open' in report
assert 'Receipt times are not compositor times' in paint['timingLimit']
assert 'assert dest.read_bytes() == source.read_bytes()' in txt(UNIT + 'verify-evidence.py')
for path in [UNIT + 'verify-evidence.py', CORRECTION + 'verify-correction.py']: ast.parse(txt(path))

unit8 = git('ls-tree', '-r', '--name-only', PRIOR, '--', PREFIX + 'ios/unit-8-caret', PREFIX + 'ios/unit-8-caret.md').decode().splitlines()
assert len(unit8) == 14
for path in unit8: assert blob(path) == blob(path, PRIOR)

# Retained unit9 is a readiness checkpoint, not a new selection/isolation result.
p9 = PREFIX + 'ios/unit-9-selection-isolation/'
e9 = obj(p9 + 'evidence.json')
a9 = [json.loads(line) for line in txt(p9 + 'actions.jsonl').splitlines()]
assert a9 == e9['actions'] and len(a9) == 4
assert [a['operation'] for a in a9] == ['app-state', 'screenshot', 'inspect', 'inspect']
assert [a['exit'] for a in a9] == [0, 0, 2, 2]
assert e9['appState'] == {'ok': True, 'state': 2}
assert all(not value['ok'] and value['error'].startswith('no Rora page') for value in e9['inspections'].values())
assert e9['lockRelease'] == obj(p9 + 'lock-release.json') == {'ok': True, 'holder': None}
assert e9['preparedProbe']['executed'] is False and sha(blob(p9 + e9['preparedProbe']['file'])) == e9['preparedProbe']['sha256']
for path, expected in e9['inputArtifactHashes'].items(): assert sha(blob(PREFIX + path, PRIOR)) == expected
run(['node', '--input-type=module', '-e', "import fs from 'node:fs';const A=Object.getPrototypeOf(async function(){}).constructor;new A(fs.readFileSync(0,'utf8'));"], blob(p9 + 'modal-state.js'))
ast.parse(txt(p9 + 'verify-evidence.py'))

out = {
    'atUtc': datetime.now(timezone.utc).isoformat(), 'reviewedSource': SOURCE, 'priorReviewedSource': PRIOR,
    'sourceBase': BASE, 'originalReviewPublication': REVIEW, 'baseline': R12,
    'artifactHashes': PINS, 'correctionDeltaPaths': delta, 'pathsSincePriorReview': since_prior,
    'runtimeTrees': trees, 'captures': captures,
    'visualReview': {'method': 'Independent visual reinspection of four unchanged original PNGs; full byte decode is not a header-recognition test.', 'firstFocusHeaderPainted': True, 'twoLineHeaderPainted': False, 'delayedMultilineHeaderPainted': False, 'laterUserScrollHeaderPainted': True},
    'preservedEvidence': {'commandRecords': 57, 'geometrySummaries': 16, 'axPreservationCleanupUnchanged': True, 'privateRawReceiptsRehashedByServer': False, 'unit8FilesUnchanged': 14},
    'chronology': {'receiptIntervalSeconds': interval, 'operationsBeforeDelayedCapture': ['screenshot', 'inspect'], 'inputBeforeLaterVisibleCapture': inputs, 'exactCompositorTimingProven': False},
    'unit9': {'status': e9['status'], 'commandRecords': 4, 'failedReads': 2, 'nativeInputActions': 0, 'freshPreservationObtained': False, 'preparedProbeExecuted': False, 'privateScreenshotReinspected': False},
    'syntaxChecks': {'python': 3, 'javascript': 1, 'deviceProbesExecuted': False},
    'mechanicalChecksPassed': True, 'reportingFinding': 'B4-IOS-R1 closed for exact successor',
    'disposition': 'review-pass within evidence-only scope',
    'remaining': ['Product header painting, keyboard/root containment and candidate native rechecks remain open.', 'Unit8 caret reproduction is retained unchanged; no fix or complete native contribution declared.', 'Unit9 readiness remains unresolved; historical preservation receipts are not a fresh device boundary.', 'Intervening iMac backend review artifacts are retained without recertification here.', 'No production, device, build, installation or deployment performed by this review.'],
}
(HERE / 'verification.json').write_text(json.dumps(out, indent=2) + '\n')
print(json.dumps({'source': SOURCE, 'pins': 5, 'correctionPaths': 7, 'capturesDecoded': 4, 'unit8FilesUnchanged': 14, 'receiptIntervalSeconds': interval, 'passed': True, 'finding': out['reportingFinding']}))
