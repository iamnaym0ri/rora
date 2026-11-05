import pathlib,subprocess,plistlib,hashlib,json
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-cfb9e32d')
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
out={'client':'cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab','native':'2f5ea072a27f21cf2c1786af13b683bcd01112d2','appSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib'),'bundleId':info['CFBundleIdentifier'],'deviceFamily':info['UIDeviceFamily'],'sdk':info['DTSDKName'],'codesignDeepStrict':True,'siwa':ent['com.apple.developer.applesignin'],'ageEntitlement':ent['com.apple.developer.declared-age-range'],'developmentSigned':ent['get-task-allow'],'assets':assets}
(E/'signed-build.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k!='assets'},indent=2))
