"""Offline provenance/chronology audit for B4-IOS-R1. No device execution.

The painted-header observations are manual; hashes preserve the inspected PNGs.
Only --write writes this audit's receipt. Requires Python standard library/Git.
"""
import ast
from datetime import datetime
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / '.git').exists())
REVIEW = 'a2ee86a498e3c7b47bbf8854397dcb4a28626d37'
SOURCE = 'c7f8c0083a92f913e429f1255f753ab01fb68b4d'
BASE = '7aadf923896521ce29d0410f23893ed5f82bd4ea'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
PREFIX = 'docs/reports/main-batch4/'
UNIT = PREFIX + 'ios/unit-2-create/'
PINS = {
    'server/reviews/ios-c7f8c008.md': '69df65cefc95ce12f873db688e90b5fdf7ff5619b4c4fe329d7d99dbcf4825c7',
    'server/reviews/ios-c7f8c008/verification.json': 'cd6ac66fcf0fb76771c371bfdd28eee98fb87af2b4c2bb6dd24bc913deb16647',
    'server/reviews/ios-c7f8c008/verify-review.py': '1a84f6eaf93b879ff6171892ceaf0f2205e0f64e2eef2ab1a3217b46910c0c82',
    'server/reviews/ios-c7f8c008/preserved-worktree-after.json': '93313fb5f39344916990a0e409ea80a68d5d33d21ae2ffe82e0cb0f3d1f46570',
    'index.md': '9d2b28e8ad18f98af735748432dbdbde9037a47bd0147e90b2ee6b790443cc4a',
}
def git(*args): return subprocess.check_output(['git', *args], cwd=ROOT)
def blob(c, p): return git('show', c + ':' + p)
def sha(b): return hashlib.sha256(b).hexdigest()
for p, h in PINS.items(): assert sha(blob(REVIEW, PREFIX + p)) == h, p

old = json.loads(blob(SOURCE, UNIT + 'evidence.json'))
new = json.loads((ROOT / UNIT / 'evidence.json').read_text())
assert set(new) - set(old) == {'headerPaintReview'}
for key in old:
    if key not in ['captures', 'limitations']: assert new[key] == old[key], key
assert new['limitations'][1:] == old['limitations'][1:]
assert len(new['captures']) == len(old['captures']) == 4
images = []
for original, current in zip(old['captures'], new['captures']):
    assert {k: v for k, v in current.items() if k != 'caption'} == original
    data = (ROOT / UNIT / current['file']).read_bytes()
    assert data == blob(SOURCE, UNIT + current['file'])
    assert sha(data) == original['sha256']
    assert data[:8] == b'\x89PNG\r\n\x1a\n' and data[12:16] == b'IHDR'
    assert list(struct.unpack('>II', data[16:24])) == current['pixels'] == [828, 1792]
    images.append({'file': current['file'], 'sha256': sha(data), 'unchanged': True})

raw = (ROOT / UNIT / 'actions.jsonl').read_bytes()
assert raw == blob(SOURCE, UNIT + 'actions.jsonl')
actions = [json.loads(line) for line in raw.splitlines()]
by = {a['name']: a for a in actions}
assert len(actions) == len(by) == 57
assert len(new['snapshots']) == 16
start, end, later = [actions.index(by[n]) for n in ['extend-description-probe', 'create-description-multiline-settled', 'create-user-scroll']]
assert [a['operation'] for a in actions[start+1:end]] == ['screenshot', 'inspect']
interval = (datetime.fromisoformat(by['create-description-multiline-settled']['at']) - datetime.fromisoformat(by['extend-description-probe']['at'])).total_seconds()
assert interval == 46.482732
paint = new['headerPaintReview']
assert paint['finding'] == 'B4-IOS-R1' and paint['reviewCommit'] == REVIEW
assert paint['receiptIntervalSeconds'] == interval
for key, name in [('lastMultilineTypingReceipt', 'extend-description-probe'), ('delayedCaptureReceipt', 'create-description-multiline-settled'), ('axReceipt', 'create-description-multiline-ax'), ('laterVisibleCaptureReceipt', 'create-user-scroll')]:
    assert paint[key] == by[name]['at']
assert paint['interveningOperations'] == [a['name'] for a in actions[start+1:end]]
inputs = [a['name'] for a in actions[end+1:later] if a['operation'] in ['tap', 'type', 'swipe']]
assert paint['interveningInputBeforeLaterVisibleCapture'] == inputs == ['clear-description-probe', 'description-keyboard-done', 'description-reopen-keyboard', 'description-user-scroll']

unit8 = git('ls-tree', '-r', '--name-only', SOURCE, '--', PREFIX + 'ios/unit-8-caret', PREFIX + 'ios/unit-8-caret.md').decode().splitlines()
assert unit8
for p in unit8: assert (ROOT / p).read_bytes() == blob(SOURCE, p), p
runtime = {}
for p in ['rora-frontend', 'rora-frontend/ios', 'backend-logic', 'shared', 'infra', 'embed-worker']:
    runtime[p] = git('rev-parse', R12 + ':' + p).decode().strip()
    for c in [SOURCE, BASE, 'HEAD']: assert git('rev-parse', c + ':' + p).decode().strip() == runtime[p]
assert not git('diff', BASE, '--', 'rora-frontend', 'backend-logic', 'shared', 'infra', 'embed-worker')
ast.parse((ROOT / UNIT / 'verify-evidence.py').read_text())
ast.parse(Path(__file__).read_text())
out = {'pass': True, 'reviewCommit': REVIEW, 'reviewedSource': SOURCE, 'sourceBase': BASE,
       'reviewArtifactHashes': PINS, 'originalCreateCaptures': images,
       'commandRecordsUnchanged': len(actions), 'geometrySummariesUnchanged': len(new['snapshots']),
       'axPreservationCleanupUnchanged': True, 'typingToDelayedCaptureReceiptSeconds': interval,
       'inputsBeforeLaterVisibleCapture': inputs, 'unit8TrackedFilesUnchanged': len(unit8),
       'runtimeTrees': runtime, 'syntaxParsedPythonFiles': 2,
       'visualMethod': 'Manual reinspection; this script hashes originals and checks chronology, not header-paint recognition.',
       'freshDeviceObservation': False, 'headerPaintCandidateAcceptance': 'open',
       'reportingFinding': 'B4-IOS-R1 addressed; independent successor review pending'}
if '--write' in sys.argv: (HERE / 'verification.json').write_text(json.dumps(out, indent=2) + '\n')
print(json.dumps(out))
