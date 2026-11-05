from phone import *
b=json.loads((E.parent/'signed-build.json').read_text());items=list(b['assets'].items());rows=[]
for i in range(0,len(items),12):
 expected=dict(items[i:i+12])
 rows.extend(read('const expected='+json.dumps(expected)+''';return await Promise.all(Object.entries(expected).map(async([path,expected])=>{const r=await fetch('/'+path);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path,sha256:hash,ok:r.ok&&hash===expected}}));'''))
d={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'release':b['client'],'method':'installed local WebView asset SHA-256; no mutation','count':len(rows),'matching':sum(v['ok'] for v in rows),'rows':rows};(E/'installed-all-assets.json').write_text(json.dumps(d,indent=2)+'\n');assert d['matching']==d['count'];print(json.dumps({k:v for k,v in d.items() if k!='rows'}))
