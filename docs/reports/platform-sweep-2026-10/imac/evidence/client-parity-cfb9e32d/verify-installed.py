from phone import *
b=json.loads((E/'signed-build.json').read_text());names=['index.html']+[p for p in b['assets'] if p.startswith('assets/index-') and p.endswith(('.js','.css'))]
d=read('const expected='+json.dumps({p:b['assets'][p] for p in names})+''';return {at:new Date().toISOString(),origin:location.origin,rows:await Promise.all(Object.entries(expected).map(async([path,expected])=>{const r=await fetch('/'+path);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');return{path,hash,expected,ok:hash===expected}}))};''')
(E/'installed-assets.json').write_text(json.dumps(d,indent=2)+'\n');assert all(v['ok'] for v in d['rows']);print(json.dumps(d))
