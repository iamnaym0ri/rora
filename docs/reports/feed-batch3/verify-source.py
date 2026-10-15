"""Refresh only changed existing client bindings; preserve every other binding."""
from pathlib import Path
import hashlib, json, subprocess
root = Path(__file__).resolve().parents[3]
manifest = root / 'shared/legal/release.json'
release = json.loads(manifest.read_text())
updated = []
changed = subprocess.check_output(['git', 'diff', '--name-only', '718d27d625d889d4d29ff77396d7c0a43f892605', '--', 'rora-frontend'], cwd=root, text=True).splitlines()
for name, expected in release['sourceBindings'].items():
    actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
    if actual != expected:
        assert name in changed and name.startswith('rora-frontend/'), name
        release['sourceBindings'][name] = actual
        updated.append(name)
manifest.write_text(json.dumps(release, indent=2) + '\n', encoding='utf-8', newline='\n')
assert release['activationAllowed'] is False
for name, expected in release['sourceBindings'].items():
    assert hashlib.sha256((root / name).read_bytes()).hexdigest() == expected, name
receipt = {'baseR': '718d27d625d889d4d29ff77396d7c0a43f892605', 'bindings': len(release['sourceBindings']), 'activationAllowed': False, 'updatedClientBindings': updated, 'allBindingsMatch': True, 'backendFilesChanged': subprocess.check_output(['git', 'diff', '--name-only', '718d27d625d889d4d29ff77396d7c0a43f892605', '--', 'backend-logic'], cwd=root, text=True).splitlines()}
(Path(__file__).parent / 'binding-integrity.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')
print(json.dumps(receipt))
