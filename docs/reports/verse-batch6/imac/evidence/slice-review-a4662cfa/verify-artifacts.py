import json,hashlib,subprocess,plistlib
from pathlib import Path
root=Path('/Users/josh/Projects/rora-main-b4'); out=Path(__file__).resolve().parent; art=root/'.b6-builds/colors-a4662-artifacts'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
receipts={}
for kind,host in [('ordinary','app.rorasocial.com'),('fixture','b6-reader-fixture.local')]:
 app=art/(kind+'.app')
 subprocess.run(['codesign','--verify','--deep','--strict',str(app)],check=True)
 subprocess.run(['codesign','-d','--extract-certificates='+str(art/(kind+'-cert-')),str(app)],check=True,capture_output=True)
 cert=sha(art/(kind+'-cert-0')); assert cert=='f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4'
 ent=plistlib.loads(subprocess.check_output(['codesign','-d','--entitlements',':-',str(app)],stderr=subprocess.DEVNULL))
 old=json.loads((root/'docs/reports/verse-batch6/imac/evidence/native-origin/build.json').read_text()); assert ent==old['entitlements']
 info=plistlib.loads((app/'Info.plist').read_bytes()); assert info['RoraWebViewHost']==host and info['CFBundleIdentifier']=='com.rorasocial.app'
 manifest={str(p.relative_to(app/'public')):sha(p) for p in sorted((app/'public').rglob('*')) if p.is_file()}
 text='\n'.join(p.read_text(errors='ignore') for p in (app/'public').rglob('*') if p.suffix in ['.js','.html','.json','.css'])
 hits=[s for s in ['b6-reader-fixture.local','__B6_DEVICE_FIXTURE__','Writes are disabled in this phone fixture.','Advance fixture time 28 minutes','Colour state samples','Close state samples','b6StateSamples'] if s in text]
 assert bool(hits)==(kind=='fixture')
 receipts[kind]={'client':'a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2','product':'f5e58bc76cb78325fad2ad48547226fac0f3d7e6','native':'1a00eb448dc2ff5ff0695c1a3799c8689ed527c8','composition':'b77481c66b2d55e2f8064bde799d6760c5d2048b','zipSha256':sha(art/(kind+'.zip')),'certificateSha256':cert,'entitlements':ent,'host':host,'appSha256':sha(app/'App'),'dylibSha256':sha(app/'App.debug.dylib'),'assets':manifest,'fixtureMarkers':hits}
 js='const manifest='+json.dumps(manifest)+";const results=[];for(const [path,hash]of Object.entries(manifest)){const r=await fetch('/'+path);const b=await r.arrayBuffer();const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');results.push({path,ok:r.ok&&h===hash,actual:h});}return {origin:location.origin,entry:[...document.scripts].map(s=>s.src),count:results.length,matching:results.filter(r=>r.ok).length,mismatches:results.filter(r=>!r.ok)};"
 (out/(kind+'-assets.js')).write_text(js)
(out/'artifacts.json').write_text(json.dumps(receipts,indent=2)+'\n')
print(json.dumps({k:{x:v[x] for x in ['zipSha256','certificateSha256','host','fixtureMarkers']} for k,v in receipts.items()},indent=2))
