"""Read-only artifact check; no configuration values are printed."""
import hashlib,json,re,subprocess,sys,zipfile
from pathlib import Path
root=Path(__file__).resolve().parents[5]; ev=Path(__file__).parent
apk=root/'rora-frontend/android/app/build/outputs/apk/debug/app-debug.apk'
sdk='C:/Users/Joshua/AppData/Local/Android/Sdk/build-tools/36.0.0/'
dump=subprocess.check_output([sdk+'aapt2.exe','dump','resources',str(apk)],text=True,encoding='utf-8')
vals=dict(re.findall(r'resource [^\n]+ string/([^\n]+)\n\s+\(\) "([^"\n]+)"',dump)); expected=json.loads((ev/'firebase-resource-fingerprints.json').read_text())
assert all(hashlib.sha256(vals[k].encode()).hexdigest()==v for k,v in expected.items())
signing=subprocess.check_output([sdk+'apksigner.bat','verify','--print-certs',str(apk)],text=True)
signer=re.search(r'certificate SHA-256 digest: ([0-9a-f]+)',signing).group(1)
assert signer=='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'
with zipfile.ZipFile(apk) as z:
 assets={n[len('assets/public/'):]:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')}
 folder=root/'rora-frontend/android/app/src/main/assets/public'; local={p.relative_to(folder).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in folder.rglob('*') if p.is_file()}; assert assets==local
 entry=re.search(r'<script[^>]+src="([^"]+)"',z.read('assets/public/index.html').decode()).group(1)
 entryHash=hashlib.sha256(z.read('assets/public'+entry)).hexdigest()
r={'source':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'apkSha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'bytes':apk.stat().st_size,'signerSha256':signer,'firebaseResourcesEqualR3':7,'assets':len(assets),'assetsEqualSynced':True,'entry':entry,'entrySha256':entryHash}
(ev/sys.argv[1]).write_text(json.dumps(r,indent=2)+'\n',encoding='utf-8'); print(json.dumps(r))
