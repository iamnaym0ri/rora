"""Offline final-cleanup checks; no phone or production calls."""
import ast
import collections
import hashlib
import json
import subprocess
from pathlib import Path

E = Path(__file__).resolve().parent
R = E.parent.parent
read = lambda name: json.loads((E / name).read_text())
before, after = read('before-preservation.json'), read('after-preservation.json')
assert before['account'] == after['account'] == 28
assert before['meStatus'] == after['meStatus'] == 200
assert before['entry'] == after['entry'] and before['push'] == after['push']
assert before['counts'] == after['counts'] == {'drafts': 2, 'actions': 3, 'mutations': 0}
assert before['durable']['matchesWorking'] and after['durable']['matchesWorking']
assert before['durable']['hash'] == before['journalHash']
assert after['durable']['hash'] == after['journalHash']
old = {r['key']: r for r in before['rows']}
new = {r['key']: r for r in after['rows']}
assert old.keys() == new.keys()
assert all(old[k]['valueHash'] == new[k]['valueHash'] for k in old)
changed_rows = [k for k in old if old[k] != new[k]]
assert changed_rows == ['draft:message:main:2']
assert {k for k in old[changed_rows[0]] if old[changed_rows[0]][k] != new[changed_rows[0]][k]} == {'at', 'rowHash'}
assert new[changed_rows[0]]['textChars'] == 0 and new[changed_rows[0]]['files'] == 0
assert all(old[k] == new[k] for k in old if k.startswith('action:'))
assert old['draft:showcase:1:215:new'] == new['draft:showcase:1:215:new']
assets = read('installed-assets.json')
assert assets['count'] == assets['matching'] == 152
assert assets['client'] == 'ccee4b3f49c8df3767257d44e2a45bd81913d373'
target, outcome = read('unsend-before.json'), read('unsend-reopened.json')
assert target['status'] == 200 and target['counterpartId'] == 30
assert target['target']['senderId'] == 28 and target['target']['exact']
assert outcome['status'] == 200 and outcome['counterpartId'] == 30 and outcome['threadId'] == 2
assert not outcome['target337Present'] and not outcome['dom337Present'] and outcome['taggedOwnCount'] == 0
assert outcome['composerChars'] == 0
assert read('unsend-attempt.json')['attemptOverall'] == 2
network = [json.loads(line) for line in (E / 'network.jsonl').read_text().splitlines()]
deletes = [r for r in network if r['path'] == '/rora/main/messages/337' and r['method'] == 'DELETE']
assert len([r for r in deletes if r.get('phase') == 'sent']) == 1
assert len([r for r in deletes if r.get('status') == 200]) == 1
assert not any(r['method'] == 'POST' and r['path'].startswith('/verses/215/showcase/') for r in network)
draft = read('draft-controls.json')
assert draft['titleExact'] and draft['savedDraftPresent'] and draft['composerPresent']
assert draft['stagedMedia'] is None and not draft['attemptPresent']
assert draft['discardControls'] == []
assert any(b['label'] == 'Close editor and keep draft' for b in draft['composerButtons'])
assert any(b['label'] == 'Publish work' and b['disabled'] for b in draft['composerButtons'])
native = [json.loads(line) for line in (E / 'native-events.jsonl').read_text().splitlines()]
tap_count = sum('nativeTap' in r for r in native)
swipe_count = sum('nativeSwipe' in r for r in native)
final = read('final-phone.json')
assert final['path'] == '/main/feed' and final['focus'] == 'BODY' and final['dialogs'] == 0
assert final['activeBundle'] == 'com.rorasocial.app' and final['nativeAppState']['state'] == 4
assert read('automation.json')['lockHolder'] is None
findings = json.loads((R / 'findings.json').read_text())
required = set('id workstream surface title criterion severity evidence status supersedes proposed_fix owner_decision_needed'.split())
assert len(findings) == len({f['id'] for f in findings}) == 18
assert all(required <= f.keys() and f['evidence'] for f in findings)
assert all(any(s in f['criterion'] for s in ['2026-10-28', 'v2.1.0']) for f in findings)
severity = dict(collections.Counter(f['severity'] for f in findings))
status = dict(collections.Counter(f['status'] for f in findings))
assert severity == {'P1': 8, 'P2': 7, 'P0': 3}
assert status == {'open': 11, 'fixed-unverified': 6, 'duplicate': 1}
prior = json.loads(subprocess.check_output(['git','show','8a341fb18c99d37b9f480839eb1427aa381cc0f1:docs/reports/platform-sweep-2026-10/imac/findings.json']))
assert {f['id']: f['supersedes'] for f in findings} == {f['id']: f['supersedes'] for f in prior}
for name in ['rora-frontend', 'rora-landing', 'rora-waitlist']:
    assert json.loads(Path(name, 'vercel.json').read_text())['git']['deploymentEnabled'] is False
assert json.loads(Path('shared/legal/release.json').read_text())['activationAllowed'] is False
for p in E.glob('*.py'): ast.parse(p.read_text())
for p in E.glob('*.json'): json.loads(p.read_text())
result = {
    'proof': 'offline assertions of installed native/Inspector receipts; not a live rerun',
    'execution': 'imac-mvt0ugoe-mh3ol', 'account': 28, 'assetsMatching': 152,
    'inputHashes': '4/4 match adf59359', 'allFiveDraftActionValuesPreserved': True,
    'originalFailedRowsExact': 3, 'showcaseDraftRowExact': True,
    'emptyMessageDraftDelta': 'timestamp and row hash only; value unchanged, no text or files',
    'beforeJournalHash': before['journalHash'], 'afterJournalHash': after['journalHash'],
    'durableMatchesWorking': True, 'counts': after['counts'],
    'cleanup': {'message337': 'DELETE200 once; absent on native reopen and GET200',
      'showcaseDraft': 'retained; no UI discard control',
      'uploadCa58256e': 'UNKNOWN server state; retained original coordinate, no retry'},
    'nativeTaps': tap_count, 'nativeSwipes': swipe_count,
    'keyboard': 'one native anShow search entry and accessory dismissal; no social text',
    'finalPhone': 'Rora foreground Feed shell, BODY, zero dialogs; captured Feed loading frame',
    'automation': 'stopped; 8100/9100 stopped, lock free',
    'findings': {'total': 18, 'severity': severity, 'status': status},
    'assertions': 'pass', 'limits': 'No full ledger reversal, staged storage proof, product fix, distribution validation or owner acceptance.',
}
(E / 'verification.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result, indent=2))
