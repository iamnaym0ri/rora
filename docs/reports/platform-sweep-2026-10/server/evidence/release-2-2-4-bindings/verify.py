"""Reproduce the binding-only validation without changing client files or building."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile

ROOT = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
OUT = Path(__file__).resolve().parent
CLIENT = '3b01193147298def40419770b18b569e76111a3b'
NODE = str(Path.home() / '.nvm/versions/node/v22.23.4/bin/node')
ENV = dict(os.environ, PATH=str(Path(NODE).parent) + ':' + os.environ['PATH'])
CHECKS = []
LEGAL = "import {assertLegalArtifactIntegrity} from './shared/legal/releaseGuard.mjs'; const r=assertLegalArtifactIntegrity({verifySources:true}); console.log(JSON.stringify({bound:Object.keys(r.sourceBindings).length,activationAllowed:r.activationAllowed}));"

def run(name, args, cwd, expected=0):
    result = subprocess.run(args, cwd=cwd, env=ENV, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    (OUT / (name + '.txt')).write_text(result.stdout)
    CHECKS.append(dict(check=name, exit=result.returncode, evidence=name + '.txt'))
    print(name, result.returncode, result.stdout[-250:])
    assert result.returncode == expected
    return result.stdout

def archive(ref, paths, temp):
    process = subprocess.Popen(['git', 'archive', ref, *paths], cwd=ROOT, stdout=subprocess.PIPE)
    subprocess.run(['tar', '-x', '-C', str(temp)], stdin=process.stdout, check=True)
    process.stdout.close()
    assert process.wait() == 0

receipt = json.loads((OUT / 'fold-receipt.json').read_text())
for path, digest in receipt['artifacts'].items():
    assert hashlib.sha256(subprocess.check_output(['git', 'show', CLIENT + ':' + path], cwd=ROOT)).hexdigest() == digest
result = run('server-only-legal', [NODE, '--input-type=module', '-e', LEGAL], ROOT, expected=1)
issues = [line.strip()[2:] for line in result.splitlines() if line.strip().startswith('- source_')]
expected = ['source_' + ('missing' if c['previous'] is None else 'mismatch') + ':' + c['path'] for c in receipt['changes']]
assert sorted(issues) == sorted(expected)
with tempfile.TemporaryDirectory(prefix='.sweep224-binding-check-', dir=ROOT) as directory:
    temp = Path(directory)
    archive('HEAD', ['shared', 'backend-logic/tests', 'backend-logic/verseArch', 'backend-logic/roraArch', 'backend-logic/package.json', 'aestheticBuilder', 'infra/release'], temp)
    archive(CLIENT, ['rora-frontend/src', 'rora-frontend/package.json'], temp)
    release = json.loads((ROOT / 'shared/legal/release.json').read_text())
    for path in release['sourceBindings']:
        target = temp / path
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            ref = CLIENT if path.startswith('rora-frontend/') else 'HEAD'
            target.write_bytes(subprocess.check_output(['git', 'show', ref + ':' + path], cwd=ROOT))
    shutil.copyfile(ROOT / 'shared/legal/release.json', temp / 'shared/legal/release.json')
    for folder in ['backend-logic', 'rora-frontend']:
        if (ROOT / folder / 'node_modules').is_dir():
            (temp / folder / 'node_modules').symlink_to(ROOT / folder / 'node_modules', target_is_directory=True)
    run('combined-legal', [NODE, '--input-type=module', '-e', LEGAL], temp)
    run('combined-freeze', [NODE, 'tests/commandPanelFreeze.contract.mjs'], temp / 'backend-logic')
run('ciGate', [NODE, '--test', 'infra/release/ciGate.test.mjs'], ROOT)
(OUT / 'checks.json').write_text(json.dumps(dict(node=subprocess.check_output([NODE, '--version'], text=True).strip(), serverBase=receipt['base'], client=CLIENT, checks=CHECKS, localClientBuild='not run; check_go denied client-build-check for server-contract-request', temporaryViewRemoved=True), indent=2) + '\n')
