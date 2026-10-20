"""Run from repository root; verifies the exact-R4 normal mobile artifact."""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import zipfile

root = Path.cwd()
evidence = root / 'docs/reports/main-batch5/android/release-r4-55a42b25'
private = root / 'output/main-b5-release-55a42b25'
source = '55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3'
assert subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip() == source
assert not subprocess.check_output(['git', 'diff', '--name-only', '--', 'rora-frontend', 'backend-logic', 'shared', 'rora-admin-portal'])
sha = lambda data: hashlib.sha256(data).hexdigest()
apk = private / 'app-debug.apk'
dist = root / 'rora-frontend/dist-mobile'
synced = root / 'rora-frontend/android/app/src/main/assets/public'
forbidden = ['MAIN-B5-R4-DEV-ONLY', '/__fixture__/service-notice',
             'Development notice fixtures', 'Fixture uncertain', 'service-notice-controls',
             'rora-service-resume', 'rora-service-warning']
with zipfile.ZipFile(apk) as package:
    assets = {n.removeprefix('assets/public/'): package.read(n)
              for n in package.namelist() if n.startswith('assets/public/') and not n.endswith('/')}
    for name, data in assets.items():
        assert data == (synced / name).read_bytes(), name
        if re.search(r'\.(html|js|css|json)$', name):
            for marker in forbidden:
                assert marker.encode() not in data, (name, marker)
    files = [p for p in dist.rglob('*') if p.is_file()]
    for file in files:
        assert file.read_bytes() == assets[file.relative_to(dist).as_posix()], file
    css = '\n'.join(data.decode() for name, data in assets.items() if name.endswith('.css'))
    dialog = re.search(r'\.rora-service-dialog\{([^}]+)\}', css).group(1)
    icon = re.search(r'\.rora-service-icon\{([^}]+)\}', css).group(1)
    button = re.search(r'\.rora-service-actions button\{([^}]+)\}', css).group(1)
    focus = re.search(r'\.rora-service-actions button:focus-visible\{([^}]+)\}', css).group(1)
    assert 'background:#000' in dialog and 'border:1px solid #ffffff' in dialog.lower()
    assert 'color:#d83a7b' in icon.lower()
    assert 'background:#000' in button and 'border:1px solid #ffffff' in button.lower()
    assert 'outline:2px solid #d83a7b' in focus.lower()
    modal_rules = re.findall(r'([^{}]*\.rora-service-[^{}]+)\{([^}]+)\}', css)
    for selector, body in modal_rules:
        if 'rora-service-access' in selector:
            continue
        assert not re.search(r'#(?:19191f|393943|302b39|46414f|bcb8c9|d0cbd8|cab4ff)\b', body, re.I), selector
    entry = re.findall(r'src="([^"]+\.js)"', assets['index.html'].decode())
signer = '2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'
assert signer in (private / 'signer.txt').read_text()
badging = (private / 'badging.txt').read_text().splitlines()[0]
assert "name='com.rorasocial.app'" in badging
assert "versionCode='2'" in badging and "versionName='1.0.0'" in badging
before = sha((private / 'installed-before.apk').read_bytes())
assert before == '31afa827799d00e08ec7b40579e9e7199431ef63864cbd6096767a3c18c9f8ff'
receipt = {
    'source': source, 'apkSha256': sha(apk.read_bytes()), 'bytes': apk.stat().st_size,
    'signerSha256': signer, 'packageName': 'com.rorasocial.app', 'versionCode': 2, 'versionName': '1.0.0',
    'priorInstalledSha256': before, 'assetsEqualSynced': len(assets), 'distFilesEqual': len(files),
    'entry': entry, 'fixtureAbsent': True, 'resumeAndWarningAbsent': True,
    'modalRules': {'dialog': dialog, 'icon': icon, 'button': button, 'focus': focus},
    'assets': [{'path': name, 'sha256': sha(data)} for name, data in sorted(assets.items())],
}
(evidence / 'build-verify.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps({k: v for k, v in receipt.items() if k not in ('assets', 'modalRules')}))
