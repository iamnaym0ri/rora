from pathlib import Path
import subprocess, json, hashlib, plistlib

E = Path(__file__).resolve().parent
ROOT = Path('/Users/josh/Projects/rora-ios-service-r11')
FRONT = ROOT / 'rora-frontend'
DEBUG = FRONT / 'ios/DerivedData/Build/Products/Debug-iphoneos/App.app'
ARCHIVE = FRONT / 'ios/build/service-r11-718d27d6-release.xcarchive/Products/Applications/App.app'
for name, app in [('debug', DEBUG), ('archive', ARCHIVE)]:
    subprocess.run(['python3', str(E / 'artifact-inspection.py'), str(app), str(E / (name + '-artifact.json'))], check=True)
old = json.loads((E.parent / 'codex-ios-feed-batch2-r10-install-2026-10-14-evidence/debug-artifact.json').read_text())
debug = json.loads((E / 'debug-artifact.json').read_text())
archive = json.loads((E / 'archive-artifact.json').read_text())
checks = {}
for item in ['app', 'extension']:
    for key in ['bundleId', 'version', 'build', 'webViewHost', 'leafCertificateSha256', 'entitlements']:
        checks[item + '.' + key] = debug[item][key] == old[item][key] == archive[item][key]
checks['capacitorConfig'] = debug['capacitorConfig'] == old['capacitorConfig'] == archive['capacitorConfig']
checks['debugReleaseWebEqual'] = debug['webManifest'] == archive['webManifest']
checks['r11WebDiffersFromR10'] = debug['webManifest'] != old['webManifest']
old_plist = plistlib.loads((Path(old['appPath']) / 'Info.plist').read_bytes())
new_plist = plistlib.loads((DEBUG / 'Info.plist').read_bytes())
checks['allOrientationSettingsPreserved'] = {k:v for k,v in old_plist.items() if 'Orientation' in k} == {k:v for k,v in new_plist.items() if 'Orientation' in k}
checks['phonePortraitSettingPreserved'] = new_plist['UISupportedInterfaceOrientations~iphone'] == ['UIInterfaceOrientationPortrait']
assert all(checks.values()), checks
bad = [b'TEMPORARY-DIAG', b'rora-cmd', b'rora.notifications.diag']
native = [DEBUG / 'App', DEBUG / 'App.debug.dylib', ARCHIVE / 'App']
assert all(not any(token in path.read_bytes() for token in bad) for path in native)
(E / 'signing-equivalence.json').write_text(json.dumps({'comparedTo':'own previously installed exact R10 Debug artifact; fresh R11 Debug/Release signatures verified', 'checks':checks, 'temporaryNativeDiagnosticStringsAbsent':True, 'distributionCertified':False}, indent=2) + '\n')
web = [{'path': str(p.relative_to(DEBUG / 'public')), 'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted((DEBUG / 'public').rglob('*')) if p.is_file()]
(E / 'web-files.json').write_text(json.dumps(web, indent=2) + '\n')
js = '''// Verify installed web resources against the exact locally signed R11 artifact.
if (location.origin !== 'capacitor://app.rorasocial.com') throw Error('Unexpected native origin');
const files = FILES;
const checked = [];
for (const item of files) {
  const response = await fetch('/' + item.path, {cache:'no-store'});
  if (!response.ok) throw Error('Resource unavailable: ' + item.path);
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()))).map(x => x.toString(16).padStart(2,'0')).join('');
  if (actual !== item.sha256) throw Error('Resource mismatch: ' + item.path);
  checked.push(item.path);
}
return {at:new Date().toISOString(),R:'718d27d625d889d4d29ff77396d7c0a43f892605',origin:location.origin,filesChecked:checked.length,allExact:true,entries:[...document.scripts].map(x=>x.src).filter(Boolean),limit:'Actual app-origin web bytes; no extraction/hash of installed native executable'};
'''.replace('FILES', json.dumps(web))
(E / 'installed-web.js').write_text(js)
zip_path = FRONT / 'ios/build/service-r11-718d27d6-debug.app.zip'
assert not zip_path.exists()
subprocess.run(['ditto','-c','-k','--sequesterRsrc','--keepParent',str(DEBUG),str(zip_path)],check=True)
(E / 'debug-package.json').write_text(json.dumps({'R':'718d27d625d889d4d29ff77396d7c0a43f892605','path':str(zip_path),'bytes':zip_path.stat().st_size,'sha256':hashlib.sha256(zip_path.read_bytes()).hexdigest()},indent=2)+'\n')
print('R11 artifacts, signing continuity, bundle manifest and installed-web verifier ready')
