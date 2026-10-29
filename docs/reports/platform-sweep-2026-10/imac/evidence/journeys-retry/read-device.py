"""Read-only preservation and local asset verification. Run under iphone hold.
Raw images and storage snapshots are kept outside git; no credential values emitted.
"""
import subprocess,json,select,pathlib,sys,hashlib,urllib.request
E=pathlib.Path(__file__).resolve().parent
P=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-journeys-retry/private')
I='/Users/josh/.local/share/rora-ios-device/bin/iphone'
mode=sys.argv[1]
p=subprocess.Popen(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'inspector-stream.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
def read(js):
 p.stdin.write(json.dumps(js)+'\n');p.stdin.flush()
 if not select.select([p.stdout],[],[],35)[0]:raise TimeoutError('Read-only inspector timeout; no mutation')
 data=json.loads(p.stdout.readline());assert data.get('ok'),data
 return data['result']
try:
 state=json.loads(subprocess.check_output([I,'app-state'],text=True));assert state['state']==4,state
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo')).get('value',{}).get('bundleId');assert active=='com.rorasocial.app'
 v=read((E/'preservation.js').read_text());assert v['account']==28 and v['meStatus']==200 and v['origin']=='capacitor://app.rorasocial.com',v
 (E/(mode+'-preservation.json')).write_text(json.dumps(v,indent=2)+'\n')
 print(json.dumps({'stage':mode,'account':v['account'],'counts':v['counts'],'journalHash':v['journalHash'],'path':v['path'],'focus':v['focus'],'dialogs':v['dialogs'],'durable':v['durable']}),flush=True)
 if mode=='probes':
  extra=read("const keys=Object.keys(localStorage);const names=document.cookie.split(';').map(x=>x.trim().split('=')[0]).filter(Boolean);const r=await fetch('https://api.rorasocial.com/rora/main/auth/providers',{credentials:'omit',cache:'no-store'});const d=await r.json();return {at:new Date().toISOString(),method:'installed WebView read-only metadata and normal provider GET',localStorageKeys:keys.length,credentialNamedKeyCount:keys.filter(x=>/token|secret|password/i.test(x)).length,sessionStorageKeys:Object.keys(sessionStorage).length,jsVisibleCookieNames:names,providerStatus:r.status,providers:Object.fromEntries(['apple','google','discord'].map(k=>[k,{available:d.providers?.[k]?.available===true}]))};")
  (E/'installed-storage-provider-metadata.json').write_text(json.dumps(extra,indent=2)+'\n');print(json.dumps(extra),flush=True)
 if mode=='before':
  manifest=json.loads(pathlib.Path('docs/reports/verse-batch6/stage2/imac/ux-ccee4b3f-evidence/ordinary-assets.json').read_text())['files'];res=[]
  for i in range(0,len(manifest),12):
   chunk=dict(list(manifest.items())[i:i+12]);r=read('const m='+json.dumps(chunk)+";return await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,sha256:a,ok:r.ok&&a===h}}));");res.extend(r)
  result={'method':'installed WebView read-only local asset hashes','client':'ccee4b3f49c8df3767257d44e2a45bd81913d373','count':len(res),'matching':sum(x['ok'] for x in res),'files':res};(E/'installed-assets.json').write_text(json.dumps(result,indent=2)+'\n');assert all(x['ok'] for x in res)
  print(json.dumps({'assets':len(res),'matching':result['matching']}),flush=True)
finally:p.terminate()
