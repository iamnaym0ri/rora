from pathlib import Path
import json,subprocess,hashlib,plistlib,datetime
E=Path(__file__).resolve().parent
R=E.parents[5]
A=R/'.b6-builds/release-f02d252d-artifacts'
W=R/'.b6-builds/release-f02d252d'
app=A/'ordinary.app'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert subprocess.check_output(['git','-C',str(W),'rev-parse','HEAD'],text=True).strip()=='f02d252d59dccdc2b92b4cc285495b340b8ee91f'
subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
sign=subprocess.run(['codesign','-dvv',str(app)],capture_output=True,text=True,check=True)
(E/'ordinary-signing.txt').write_text(sign.stderr)
assert 'TeamIdentifier=9W8CN9V8NR' in sign.stderr
info=plistlib.loads((app/'Info.plist').read_bytes());assert info['CFBundleIdentifier']=='com.rorasocial.app'
config=json.loads((app/'capacitor.config.json').read_text());assert config['server']['hostname']=='localhost' and 'url' not in config['server'] and info['RoraWebViewHost']=='app.rorasocial.com'
assets={str(p.relative_to(app/'public')):sha(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
(E/'ordinary-assets.json').write_text(json.dumps({'files':assets},indent=2)+'\n')
old=json.loads((E.parent/'client-review-c0d3fcfe-evidence/ordinary-assets.json').read_text())['files']
fixtureMarkers=['__B6_DEVICE_FIXTURE__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','__CP09_FULL__','b6-reader-fixture.local']
found=[]
for p in (app/'public').rglob('*'):
 if p.is_file() and p.suffix in ['.js','.html','.json','.css']:
  text=p.read_text(errors='replace')
  found += [str(p.relative_to(app))+':'+x for x in fixtureMarkers if x in text]
assert not found,found
assert not any('fixture' in k.lower() for k in assets)
files={str(p.relative_to(app)):sha(p) for p in sorted(app.rglob('*')) if p.is_file()}
manifest=''.join(h+'  '+p+'\n' for p,h in files.items())
(E/'app-sha256-manifest.txt').write_text(manifest)
status=subprocess.check_output(['git','-C',str(W),'status','--short'],text=True)
diff=subprocess.check_output(['git','-C',str(W),'diff','--','rora-frontend/ios'],text=True)
(E/'generated-build-paths.diff').write_text(diff)
receipt={'source':'f02d252d59dccdc2b92b4cc285495b340b8ee91f','at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'ordinary':True,'installed':False,'configuration':'Debug, existing development signing; ordinary release-channel profile','appId':info['CFBundleIdentifier'],'version':info['CFBundleShortVersionString'],'build':info['CFBundleVersion'],'zipSha256':sha(A/'ordinary.zip'),'zipBytes':(A/'ordinary.zip').stat().st_size,'executableSha256':sha(app/info['CFBundleExecutable']),'appManifestSha256':hashlib.sha256(manifest.encode()).hexdigest(),'assetsCount':len(assets),'assetsByteEqualReviewedCandidate':assets==old,'fixtureMarkers':found,'serverConfig':config['server'],'nativeWebViewHost':info['RoraWebViewHost'],'siteOrigin':'https://rorasocial.com','apiOrigin':'https://api.rorasocial.com','activationAllowed':json.loads((W/'shared/legal/release.json').read_text())['activationAllowed'],'generatedStatus':status,'appPath':str(app),'zipPath':str(A/'ordinary.zip')}
assert receipt['activationAllowed'] is False
(E/'build-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
for n in ['ordinary-mobile.log','ordinary-cap.log','ordinary-xcode.log']:(E/n).write_bytes((A/n).read_bytes())
print(json.dumps(receipt,indent=2))
