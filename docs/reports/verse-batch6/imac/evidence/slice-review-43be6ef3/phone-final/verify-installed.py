from pathlib import Path
import subprocess,json,sys
E=Path(__file__).resolve().parent;kind=sys.argv[1];a=json.loads((E.parent/'artifacts.json').read_text())[kind];entries=list(a['assets'].items());results=[]
for i in range(0,len(entries),12):
 js='const m='+json.dumps(dict(entries[i:i+12]))+''';return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__B6_DEVICE_FIXTURE__,results:await Promise.all(Object.entries(m).map(async([p,h])=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),15000);const r=await fetch('/'+p,{signal:c.signal});const b=await r.arrayBuffer();clearTimeout(t);const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};'''
 o=subprocess.check_output(['/Users/josh/.cache/rora-ios-tooling/wi',js],text=True,timeout=60);(E/(kind+'-assets-'+str(i)+'.json')).write_text(o);d=json.loads(o);assert d['origin']=='capacitor://'+a['host'];assert d['fixture']==(kind!='ordinary');results.extend(d['results']);assert all(x['ok'] for x in d['results']);print(i,len(d['results']),flush=True)
(E/(kind+'-installed-assets.json')).write_text(json.dumps({'at':d['at'],'origin':d['origin'],'fixture':d['fixture'],'count':len(results),'matching':sum(x['ok'] for x in results),'results':results},indent=2))
