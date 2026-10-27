"""Validate a local readiness build against the retained Stage 1 receipt; no phone writes."""
import hashlib,json,plistlib,subprocess,datetime
from pathlib import Path
A=Path('.b6-builds/stage2-readiness'); E=Path(__file__).resolve().parent
app=A/'ordinary.app'; old=json.loads((A/'stage1-receipt/artifacts.json').read_text())['ordinary']
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assets={str(p.relative_to(app/'public')):h(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True,capture_output=True)
ents=lambda p:plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(p)],stderr=subprocess.DEVNULL))
subprocess.run(['codesign','-d','--extract-certificates='+str(A/'certificate'),str(app)],check=True,capture_output=True)
identity=plistlib.loads((app/'Info.plist').read_bytes())
checks={'all152AssetsEqualStage1':assets==old['assets'],'signerEqualStage1':h(A/'certificate0')==old['certificateSha256'],'entitlementsEqualStage1':ents(app)==old['entitlements'],'codesignStrict':True,'buildSuccess':'** BUILD SUCCEEDED **' in (A/'xcode-build.log').read_text(),'noFixture':json.loads((A/'fixture-absence.json').read_text())['fixtureAbsent'],'trackedBuildTreeClean':not subprocess.check_output(['git','-C','.b6-builds/release-9a2ca7cc','status','--porcelain','--untracked-files=no'],text=True).strip()}
assert all(checks.values()),checks
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','nativeTree':'3c19c1672ae73f92c270ef583e5d9100c39490c8','profile':'ordinary signed Debug, release channel, unchanged R4 profile','siteOrigin':'https://rorasocial.com','appHost':'app.rorasocial.com','buildOnly':True,'checkGo':{'action':'ios-build','execution':'imac-mvkftxsy-2nqkj','go':True},'checks':checks,'zipSha256':h(A/'ordinary.zip'),'appSha256':h(app/'App'),'dylibSha256':h(app/'App.debug.dylib'),'certificateSha256':h(A/'certificate0'),'assetsCount':len(assets),'logHashes':{n:h(A/n) for n in ['mobile-build.log','cap-sync.log','xcode-build.log','fixture-absence.json']},'identity':{k:identity[k] for k in ['CFBundleIdentifier','CFBundleShortVersionString','CFBundleVersion','RoraWebViewHost']}}
(E/'build-verification.json').write_text(json.dumps(v,indent=2)+'\n')
print(json.dumps({'checks':checks,'zipSha256':v['zipSha256'],'assets':len(assets)},indent=2))
