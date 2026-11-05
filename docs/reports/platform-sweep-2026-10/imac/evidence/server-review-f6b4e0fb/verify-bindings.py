"""Read exact Git objects; run the existing legal guard in a temporary review view. No build."""
from pathlib import Path
import datetime
import hashlib
import json
import re
import subprocess
import tempfile

ROOT = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
OUT = Path(__file__).resolve().parent
BASE = '67101a60818a2d3e73b604315fafd83aa0ec030b'
SOURCE = 'f6b4e0fb6f0203abf59449f00b6d90758b623fa8'
CLIENT = '3b01193147298def40419770b18b569e76111a3b'
NODE = '/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def blob(ref, path):
    assert not path.startswith('/') and '..' not in Path(path).parts
    assert not path.startswith('docs/parking')
    return git('show', ref + ':' + path)

def obj(ref, path):
    return json.loads(blob(ref, path))

def digest(data):
    return hashlib.sha256(data).hexdigest()

subprocess.run(['git', 'merge-base', '--is-ancestor', BASE, SOURCE], cwd=ROOT, check=True)
inputs = {
    'docs/reports/platform-sweep-2026-10/server/release-2-2-4-source.md': 'fe80d86199519b8e3b40257ceb1482fff9e5a48c7d0cb2b7b4c745c7cbe3537a',
    'docs/reports/platform-sweep-2026-10/server/context.md': '23659a7c5e1bdfdcf8c92d91368f6cf16d1bac462c23f0b0a7a384b0d58365d8',
    'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-bindings/fold-receipt.json': '09cf48e2a20f59218f1093d7165dd69189d4c322164836059ea253da33b493a1',
    'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-bindings/checks.json': '3a1835404cd6af88ef4ef296b2280cfa2df589ab0ee1ed072b665f65ae402dbb',
}
for path, expected in inputs.items():
    assert digest(blob(SOURCE, path)) == expected, path
fold = obj(SOURCE, 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-bindings/fold-receipt.json')
assert fold['client'] == CLIENT and fold['base'] == BASE
for path, expected in fold['artifacts'].items():
    assert digest(blob(CLIENT, path)) == expected, path

request_path = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
request = obj(CLIENT, request_path)
assert blob(CLIENT, request_path) == blob(SOURCE, 'docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-bindings/android-request.json')
assert request['activationAllowed'] is False and request['boundFilesFinal'] is True
required = {path: item['required'] for path, item in request['files'].items()}
for path, value in request['newFiles'].items():
    if path in required:
        assert required[path] == value
    required[path] = value
assert len(required) == 25

before = obj(BASE, 'shared/legal/release.json')
after = obj(SOURCE, 'shared/legal/release.json')
assert {k: v for k, v in before.items() if k != 'sourceBindings'} == {k: v for k, v in after.items() if k != 'sourceBindings'}
assert after['activationAllowed'] is False
b, a = before['sourceBindings'], after['sourceBindings']
assert len(b) == 356 and len(a) == 357
changed = sorted(p for p in set(a) | set(b) if a.get(p) != b.get(p))
approved = sorted([
    'rora-frontend/src/main/messages/lib/nativeAttachmentActions.js',
    'rora-frontend/src/platform/composerStages.js',
    'rora-frontend/src/platform/useComposerStages.js',
    'rora-frontend/src/blocks/features/reader/readerWorkFileStage.js',
    'rora-frontend/src/platform/ComposerRecoveryExit.jsx',
    'rora-frontend/src/platform/stageTransport.js',
])
assert changed == approved
for path, expected in required.items():
    assert digest(blob(CLIENT, path)) == expected == a[path], path
assert sum(b.get(p) == h for p, h in required.items()) == 19
assert sum(p in b for p in changed) == 5
changes = [{'path': p, 'before': b.get(p), 'after': a[p]} for p in changed]
names = git('diff', '--name-only', BASE, SOURCE).decode().splitlines()
assert len(names) == 11
assert all(p == 'shared/legal/release.json' or p.startswith('docs/reports/platform-sweep-2026-10/server/') for p in names)
trees = {}
for path in ['backend-logic', 'rora-frontend', 'rora-admin-portal', 'embed-worker', '.github', 'aestheticBuilder', 'infra']:
    old = git('rev-parse', BASE + ':' + path).decode().strip()
    new = git('rev-parse', SOURCE + ':' + path).decode().strip()
    assert old == new, path
    trees[path] = new
assert blob(BASE, 'shared/legal/releaseGuard.mjs') == blob(SOURCE, 'shared/legal/releaseGuard.mjs')
assert blob(BASE, 'shared/legal/catalog.json') == blob(SOURCE, 'shared/legal/catalog.json')
for path in ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']:
    assert obj(SOURCE, path)['git']['deploymentEnabled'] is False

expression = "import {assertLegalArtifactIntegrity} from './shared/legal/releaseGuard.mjs'; const r=assertLegalArtifactIntegrity({verifySources:true}); console.log(JSON.stringify({bindings:Object.keys(r.sourceBindings).length,activationAllowed:r.activationAllowed}));"
expected_issues = sorted('source_' + ('mismatch' if p in b else 'missing') + ':' + p for p in changed)
with tempfile.TemporaryDirectory(prefix='f6-binding-review-', dir=ROOT / '.b6-builds') as directory:
    view = Path(directory)
    # Copy only guard/catalog/manifest and their explicitly named inputs. No build or dependency install.
    for path in sorted(set(a) | {'shared/legal/catalog.json', 'shared/legal/release.json', 'shared/legal/releaseGuard.mjs'}):
        exists = subprocess.run(['git', 'cat-file', '-e', SOURCE + ':' + path], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
        if exists:
            target = view / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob(SOURCE, path))
    run = subprocess.run([NODE, '--input-type=module', '-e', expression], cwd=view, capture_output=True, text=True)
    assert run.returncode == 1
    issues = sorted(re.findall(r'^- (source_[^\r\n]+)', run.stderr, re.M))
    assert issues == expected_issues, issues
    (OUT / 'server-only-legal.txt').write_text('Expected guard exit 1; exactly six pending Android files:\n' + '\n'.join(issues) + '\n')
    for path in a:
        if path.startswith('rora-frontend/'):
            target = view / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob(CLIENT, path))
    run = subprocess.run([NODE, '--input-type=module', '-e', expression], cwd=view, capture_output=True, text=True)
    assert run.returncode == 0, run.stderr
    assert json.loads(run.stdout) == {'bindings': 357, 'activationAllowed': False}
    (OUT / 'combined-legal.txt').write_text(run.stdout)

receipt = {
    'source': SOURCE, 'base': BASE, 'client': CLIENT,
    'at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'serverInputArtifacts': inputs, 'androidArtifactsVerified': fold['artifacts'],
    'requestHashesVerified': 25, 'unchangedRequestedBindings': 19,
    'bindingCountBefore': 356, 'bindingCountAfter': 357, 'changes': changes,
    'otherReleaseFieldsChanged': False, 'activationAllowed': False,
    'unchangedTrees': trees, 'serverOnlyIssues': issues,
    'combinedLegal': {'exit': 0, 'bindings': 357},
    'temporaryViewRemoved': not view.exists(),
    'buildInstallProductionActions': False,
}
(OUT / 'verification.json').write_text(json.dumps(receipt, indent=2) + '\n')
print('PASS: input artifacts4/4, Android artifacts4/4, requested hashes25/25; exactly5 refreshed+1 new binding; 19 unchanged.')
print('PASS: all other release fields and product trees unchanged; activationAllowed=false; three deploy guards false.')
print('PASS: server-only guard has exactly6 approved issues; combined guard357/357; temporary view removed; no build/install/production.')
