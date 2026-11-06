import pathlib,zipfile,hashlib,json,subprocess
root=pathlib.Path('C:/rw/main-b4');out=root/'output/release225-installed';ev=root/'docs/reports/platform-sweep-2026-10/android/evidence/release225-installed';apk=out/'rora-ddfbe34e-debug.apk';dist=out/'source/rora-frontend/dist-mobile'
hash=lambda b:hashlib.sha256(b).hexdigest()
with zipfile.ZipFile(apk) as z:
 rows=[]
 for p in dist.rglob('*'):
  if p.is_file():
   name='assets/public/'+p.relative_to(dist).as_posix();expected=hash(p.read_bytes());actual=hash(z.read(name));rows.append({'path':name,'sha256':actual,'match':actual==expected})
 extras=[n for n in z.namelist() if any(x in n.lower() for x in ['call-preview','.env','parking']) or n.endswith('.map')]
 assert all(r['match'] for r in rows) and not extras
 index=z.read('assets/public/index.html').decode();config=json.loads(z.read('assets/capacitor.config.json'))
 assert config['appId']=='com.rorasocial.app' and config['server']['hostname']=='localhost' and config['server']['cleartext']==False
 java='C:/Users/Joshua/AppData/Local/Programs/rora-toolchain/jdk-21.0.12.1+1/bin/java.exe';jar='C:/Users/Joshua/AppData/Local/Android/Sdk/build-tools/36.0.0/lib/apksigner.jar'
 cert=subprocess.check_output([java,'-jar',jar,'verify','--print-certs',str(apk)]).decode()
 expectedCert='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'
 assert expectedCert in cert.lower()
 result={'release':'ddfbe34e8a03efd6bb8284e139cfc19375f7c678','path':str(apk),'bytes':apk.stat().st_size,'sha256':hash(apk.read_bytes()),'developmentCertificateSha256':expectedCert,'assets':rows,'assetCount':len(rows),'extraForbiddenPaths':extras,'config':config,'indexSha256':hash(index.encode())}
 (ev/'artifact.json').write_text(json.dumps(result,indent=2)+'\n')
 print(json.dumps({k:v for k,v in result.items() if k not in ['assets','config']}))
