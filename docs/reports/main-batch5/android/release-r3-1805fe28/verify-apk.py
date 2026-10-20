import hashlib,json,re,subprocess,zipfile
from pathlib import Path
root=Path.cwd(); ev=root/'docs/reports/main-batch5/android/release-r3-1805fe28'; sdk=Path('C:/Users/Joshua/AppData/Local/Android/Sdk/build-tools/36.0.0')
apk=root/'rora-frontend/android/app/build/outputs/apk/debug/app-debug.apk'; before=root/'output/main-b5-release-1805fe28/installed-before.apk'
sha=lambda b:hashlib.sha256(b).hexdigest()
assert sha(before.read_bytes())=='66b1acc067afa13b537b56316136b8f5401bd23a4dc8c6d7d1d36aeca2b45954'
java='C:/Users/Joshua/AppData/Local/Programs/rora-toolchain/jdk-21.0.12.1+1/bin/java.exe'
signing=subprocess.check_output([java,'-jar',str(sdk/'lib/apksigner.jar'),'verify','--print-certs',str(apk)],text=True,encoding='utf-8')
signer=re.search(r'certificate SHA-256 digest: ([0-9a-f]+)',signing).group(1);assert signer=='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'
(ev/'signer.txt').write_text(signing,encoding='utf-8')
def resources(file):
 dump=subprocess.check_output([str(sdk/'aapt2.exe'),'dump','resources',str(file)],text=True,encoding='utf-8');return dict(re.findall(r'resource [^\n]+ string/([^\n]+)\n\s+\(\) "([^"\n]+)"',dump))
old,new=resources(before),resources(apk)
keys=['default_web_client_id','gcm_defaultSenderId','google_api_key','google_app_id','google_crash_reporting_api_key','google_storage_bucket','project_id']
assert all(old.get(k) and old[k]==new.get(k) for k in keys)
with zipfile.ZipFile(apk) as z:
 assets={n[len('assets/public/'):]:sha(z.read(n)) for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')}
 folder=root/'rora-frontend/android/app/src/main/assets/public'; local={p.relative_to(folder).as_posix():sha(p.read_bytes()) for p in folder.rglob('*') if p.is_file()};assert assets==local
 dist=root/'rora-frontend/dist-mobile'; built={p.relative_to(dist).as_posix():sha(p.read_bytes()) for p in dist.rglob('*') if p.is_file()};assert all(assets.get(k)==v for k,v in built.items())
 entry=re.search(r'<script[^>]+src="([^"]+)"',z.read('assets/public/index.html').decode()).group(1)
result={'source':subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip(),'apkSha256':sha(apk.read_bytes()),'bytes':apk.stat().st_size,'signerSha256':signer,'firebaseResourcesEqualR3':7,'assetsEqualSynced':len(assets),'distFilesEqual':len(built),'entry':entry,'sourceTrees':{p:subprocess.check_output(['git','rev-parse','HEAD:'+p],text=True).strip() for p in ['rora-frontend/src','rora-frontend/android','backend-logic','rora-frontend/ios']}}
assert result['source']=='1805fe28588588fc8b744c73ba0c0ca0f8d701da'
badging=subprocess.check_output([str(sdk/'aapt2.exe'),'dump','badging',str(apk)],text=True,encoding='utf-8')
match=re.search(r"package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'",badging)
assert match.groups()==('com.rorasocial.app','2','1.0.0')
result['packageName'], result['versionCode'], result['versionName']=match.groups()
(ev/'build-verify.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8');print(json.dumps(result))
