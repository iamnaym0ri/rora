from pathlib import Path
import json,subprocess
E=Path(__file__).resolve().parent;old=E.parent/'slice-review-33140e42';W='/Users/josh/.cache/rora-ios-tooling/wi'
r=subprocess.check_output([W,(E/'preservation.js').read_text()],text=True,timeout=60);d=json.loads(r);p=json.loads((old/'final-preservation.json').read_text())
for k in ['account','counts','rows','journalHash','durable','push']:assert d[k]==p[k],k
assert d['path']=='/main/feed' and d['dialogs']==0 and d['viewport']['vvHeight']==896
(E/'current-preservation.json').write_text(r)
print(json.dumps({k:d[k] for k in ['account','counts','journalHash','path','viewport']}))
a=json.loads((old/'artifacts.json').read_text())['ordinary'];assets={k:v for k,v in a['assets'].items() if k=='index.html' or ('index-' in k and k.endswith(('.js','.css')))}
js='const m='+json.dumps(assets)+''';const rows=await Promise.all(Object.entries(m).map(async([p,want])=>{const r=await fetch('/'+p);const b=await r.arrayBuffer();const sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(v=>v.toString(16).padStart(2,'0')).join('');return {path:p,sha,ok:r.ok&&sha===want}}));return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__B6_DEVICE_FIXTURE__,scale:document.documentElement.style.webkitTextSizeAdjust,rows};'''
o=subprocess.check_output([W,js],text=True,timeout=60);x=json.loads(o);assert not x['fixture'] and x['scale']=='' and all(v['ok'] for v in x['rows']);(E/'installed-entry-fingerprint.json').write_text(o);print('prior ordinary entry assets matched',len(x['rows']))
