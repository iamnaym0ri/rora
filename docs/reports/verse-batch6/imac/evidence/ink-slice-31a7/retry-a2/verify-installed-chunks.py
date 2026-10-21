"""Read installed bundled files in bounded groups; run inside iphone hold.
The ordinary file set is large; a whole-manifest Inspector evaluation timed out.
Each independent chunk is persisted, with no install/build or data changes.
"""
from pathlib import Path
import json,subprocess
E=Path(__file__).resolve().parent.parent
manifest=json.loads((E/'artifacts.json').read_text())['ordinary']['assets']; entries=list(manifest.items());results=[]
for i in range(0,len(entries),12):
 chunk=entries[i:i+12];out=E/'retry-a2'/f'ordinary-assets-{i//12:02}.json'
 js='const manifest='+json.dumps(dict(chunk))+''';const results=await Promise.all(Object.entries(manifest).map(async([path,hash])=>{try{const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);const r=await fetch('/'+path,{signal:controller.signal});const b=await r.arrayBuffer();clearTimeout(timeout);const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path,ok:r.ok&&actual===hash,actual};}catch(e){return {path,ok:false,error:String(e)}}}));return {at:new Date().toISOString(),origin:location.origin,entry:[...document.scripts].map(s=>s.src),fixture:!!window.__B6_DEVICE_FIXTURE__,results};'''
 r=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/wi',js],capture_output=True,text=True,timeout=65)
 out.write_text(r.stdout)
 if r.returncode:raise SystemExit(f'Inspector chunk {i//12} failed; receipt retained')
 d=json.loads(r.stdout);assert d['origin']=='capacitor://app.rorasocial.com' and not d['fixture'];results.extend(d['results']);print(f'chunk {i//12}: {sum(x["ok"] for x in d["results"])}/{len(chunk)}',flush=True)
 assert all(x['ok'] for x in d['results']),d['results']
summary={'at':d['at'],'method':'read-only Web Inspector, 12-file chunks','origin':d['origin'],'entry':d['entry'],'fixture':d['fixture'],'count':len(results),'matching':sum(x['ok'] for x in results),'mismatches':[x for x in results if not x['ok']]}
(E/'ordinary-installed-assets.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary),flush=True)
