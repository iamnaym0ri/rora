import json,hashlib,subprocess,plistlib
from pathlib import Path
root=Path('/Users/josh/Projects/rora-main-b4')
build=root/'.b6-builds/native-origin'
e=root/'.b6-builds/native-origin-evidence'
out=root/'docs/reports/verse-batch6/imac/evidence/native-origin'
app=build/'rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True,capture_output=True)
subprocess.run(['codesign','-d','--extract-certificates='+str(e/'cert-'),str(app)],check=True,capture_output=True)
cert=sha(e/'cert-0')
assert cert=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4'
ent=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(app)],stderr=subprocess.DEVNULL))
old=json.loads(subprocess.check_output(['git','show','ios/b5-owner-fixes:docs/reports/main-batch5/ios/owner-fixes-2026-10-20/pass-2/evidence/build.json'],cwd=root))
assert ent==old['entitlements']
info=plistlib.loads((app/'Info.plist').read_bytes())
assert info['CFBundleIdentifier']=='com.rorasocial.app' and info['CFBundleVersion']=='1' and info['CFBundleShortVersionString']=='1.0.0'
assert info['RoraWebViewHost']=='app.rorasocial.com'
s=(out/'baseline-assets.js').read_text(); manifest=json.loads(s.split('const manifest=',1)[1].split('; const results',1)[0])
assert all(sha(app/'public'/path)==h for path,h in manifest.items())
assert len(manifest)==152
fixture=json.loads((e/'fixture-absence.json').read_text());assert fixture['fixtureAbsent']
subprocess.run(['ditto','-c','-k','--sequesterRsrc','--keepParent',str(app),str(e/'App.zip')],check=True)
receipt={'source':subprocess.check_output(['git','rev-parse','HEAD'],cwd=build,text=True).strip(),'profile':'Debug iPhoneOS, release channel; normal B5 config','archiveSha256':sha(e/'App.zip'),'archivePath':str(e/'App.zip'),'certificateSha256':cert,'entitlements':ent,'executableSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib'),'webAssets':{'count':152,'allEqualBaseline':True,'entry':'index-CoUpniGg.js'},'fixtureAbsent':True,'nativeOnly':True}
(out/'build.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps(receipt,indent=2))
