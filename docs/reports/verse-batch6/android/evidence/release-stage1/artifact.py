"""Verify exact packaged assets and signer; no device or product mutations."""
import hashlib,json,pathlib,subprocess,sys,zipfile
root=pathlib.Path('C:/rw/main-b4')
out=pathlib.Path(__file__).parent
release='9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc'
apk=root/'output/b6-release-9a2ca7cc.apk'
before=root/'output/b6-release-before.apk'
installed=root/'output/b6-release-installed.apk'
sha=lambda b:hashlib.sha256(b).hexdigest()
def signer(p):
 r=subprocess.run(['C:/Users/Joshua/AppData/Local/Android/Sdk/build-tools/36.0.0/apksigner.bat','verify','--print-certs',str(p)],capture_output=True,text=True,check=True)
 return next(s.split(': ',1)[1] for s in r.stdout.splitlines() if 'certificate SHA-256 digest:' in s)
assert subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()==release
subprocess.run(['git','diff','--exit-code','HEAD','--','rora-frontend','backend-logic','shared'],cwd=root,check=True)
with zipfile.ZipFile(apk) as z:
 assets={n:sha(z.read(n)) for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')}
 assert len(assets)==152,len(assets)
 packaged={p.relative_to(root/'rora-frontend/android/app/src/main/assets').as_posix():sha(p.read_bytes()) for p in (root/'rora-frontend/android/app/src/main/assets/public').rglob('*') if p.is_file()}
 assert assets=={'assets/'+n:h for n,h in packaged.items()}
 dist={p.relative_to(root/'rora-frontend/dist-mobile').as_posix():sha(p.read_bytes()) for p in (root/'rora-frontend/dist-mobile').rglob('*') if p.is_file()}
 assert all(assets['assets/public/'+n]==h for n,h in dist.items())
 config=json.loads(z.read('assets/capacitor.config.json'))
 assert config['appId']=='com.rorasocial.app'
 assert config.get('server',{}).get('hostname','localhost')=='localhost'
 contents=b'\n'.join(z.read(n) for n in assets if n.endswith(('.js','.html','.css')))
 markers=[s for s in [b'b6-reader-fixture.local',b'__B6_DEVICE_FIXTURE__',b'verse-b6-device.js',b'b6-isolated-device-fixture',b'verse-b6-device-data',b'verse-b6-de-data'] if s in contents]
 assert not markers,markers
 cert=signer(apk)
 assert cert==signer(before)=='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'
 result={'source':release,'apk':str(apk),'apkSha256':sha(apk.read_bytes()),'beforeApkSha256':sha(before.read_bytes()),'signerSha256':cert,'assetCount':len(assets),'allPackagedAssetsMatch':True,'distAssetsMatch':True,'hostname':config.get('server',{}).get('hostname','localhost'),'fixtureMarkers':[], 'assets':assets}
 if installed.exists():
  result['installedPulledSha256']=sha(installed.read_bytes())
  assert result['installedPulledSha256']==result['apkSha256']
  assert signer(installed)==cert
 (out/'artifact.json').write_text(json.dumps(result,indent=2)+'\n')
 print(json.dumps({k:v for k,v in result.items() if k!='assets'}))
