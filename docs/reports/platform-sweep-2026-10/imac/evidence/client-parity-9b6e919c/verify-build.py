import pathlib,subprocess,plistlib,hashlib,json
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-9b6e919c')
app=A/'DerivedData/Build/Products/Debug-iphoneos/App.app'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True,capture_output=True)
info=plistlib.loads((app/'Info.plist').read_bytes())
ent=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(app)],stderr=subprocess.DEVNULL))
assert info['CFBundleIdentifier']=='com.rorasocial.app' and info['UIDeviceFamily']==[1]
assert ent['com.apple.developer.applesignin']==['Default'] and ent['com.apple.developer.declared-age-range'] is True and ent['get-task-allow'] is True
assets={str(p.relative_to(app/'public')):sha(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
for p in (app/'public').rglob('*.js'):
 assert b'__parityOptout' not in p.read_bytes(),p
out={'client':'9b6e919c8eaa68512aacb5051bcf8b9d3d942e00','native':'35b27392b4df3f7147fbccf2111988492968991c','appSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib'),'bundleId':info['CFBundleIdentifier'],'deviceFamily':info['UIDeviceFamily'],'sdk':info['DTSDKName'],'codesignDeepStrict':True,'siwa':ent['com.apple.developer.applesignin'],'ageEntitlement':ent['com.apple.developer.declared-age-range'],'developmentSigned':ent['get-task-allow'],'assets':assets}
manifests=[]; types=set()
for path in sorted(app.rglob('PrivacyInfo.xcprivacy')):
 d=plistlib.loads(path.read_bytes());t=[v['NSPrivacyCollectedDataType'] for v in d.get('NSPrivacyCollectedDataTypes',[])];types.update(t)
 manifests.append({'path':str(path.relative_to(app)),'sha256':sha(path),'collectedTypes':t})
assert sha(app/'PrivacyInfo.xcprivacy')=='2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee'
assert len(types)==15 and 'NSPrivacyCollectedDataTypePhoneNumber' in types
assert (app/'PrivacyInfo.xcprivacy').read_bytes()==(A/'source/rora-frontend/ios/App/App/PrivacyInfo.xcprivacy').read_bytes()
zipfile=A/'Rora-9b6e919c.app.zip';assert not zipfile.exists(),'already packaged; read receipt'
subprocess.run(['ditto','-c','-k','--sequesterRsrc','--keepParent',str(app),str(zipfile)],check=True)
out.update({'privacyManifests':manifests,'aggregateCollectedTypeCount':len(types),'privacyManifestSha256':sha(app/'PrivacyInfo.xcprivacy'),'zipPath':str(zipfile),'zipSha256':sha(zipfile),'version':info['CFBundleShortVersionString'],'build':info['CFBundleVersion']})
(E/'signed-build.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k not in ['assets','privacyManifests']},indent=2))
