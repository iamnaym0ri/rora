import json,hashlib,subprocess,plistlib
from pathlib import Path
root=Path('/Users/josh/Projects/rora-main-b4'); out=Path(__file__).resolve().parent; art=root/'.b6-builds/release-9a2ca7cc-artifacts'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
receipts={}
for kind,host in [('ordinary','app.rorasocial.com')]:
 app=art/(kind+'.app')
 subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
 subprocess.run(['codesign','-d','--extract-certificates='+str(art/(kind+'-cert-')),str(app)],check=True,capture_output=True)
 cert=sha(art/(kind+'-cert-0')); assert cert=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4'
 ent=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(app)],stderr=subprocess.DEVNULL))
 old=json.loads((root/'docs/reports/verse-batch6/imac/evidence/native-origin/build.json').read_text()); assert ent==old['entitlements']
 info=plistlib.loads((app/'Info.plist').read_bytes()); assert info['RoraWebViewHost']==host and info['CFBundleIdentifier']=='com.rorasocial.app'
 manifest={str(p.relative_to(app/'public')):sha(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
 text='\n'.join(p.read_text(errors='ignore') for p in (app/'public').rglob('*') if p.suffix in ['.js','.html','.json','.css'])
 hits=[s for s in ['b6-reader-fixture.local','__B6_DEVICE_FIXTURE__','Writes are disabled in this phone fixture.','Advance fixture time 28 minutes'] if s in text]
 assert bool(hits)==(kind!='ordinary')
 receipts[kind]={'client':'1557ccdd41e4cea68de20f2ae39e7ece0485ebfe','product':'d2a386cc1e86b3756e73cd0c338a97115ddad068','native':'1a00eb448dc2ff5ff0695c1a3799c8689ed527c8','source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','composition':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','zipSha256':sha(art/(kind+'.zip')),'certificateSha256':cert,'entitlements':ent,'host':host,'appSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib'),'assets':manifest,'fixtureMarkers':hits}
 js='const manifest='+json.dumps(manifest)+";const results=[];for(const [path,hash]of Object.entries(manifest)){const r=await fetch('/'+path);const b=await r.arrayBuffer();const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');results.push({path,ok:r.ok&&h===hash,actual:h});}return {origin:location.origin,entry:[...document.scripts].map(s=>s.src),count:results.length,matching:results.filter(r=>r.ok).length,mismatches:results.filter(r=>!r.ok)};"
 (out/(kind+'-assets.js')).write_text(js)
(out/'artifacts.json').write_text(json.dumps(receipts,indent=2)+'\n')
print(json.dumps({k:{x:v[x] for x in ['zipSha256','certificateSha256','host','fixtureMarkers']} for k,v in receipts.items()},indent=2))
