from phone import *
import sys
name=sys.argv[1];ordinary=name=='ordinary'
expected='capacitor://app.rorasocial.com' if ordinary else 'capacitor://b6-reader-fixture.local'
m=json.loads((E/(name+'-assets.json')).read_text())['files'];results=[]
for i in range(0,len(m),12):
 chunk=dict(list(m.items())[i:i+12])
 r=read('const m='+json.dumps(chunk)+";return {at:new Date().toISOString(),origin:location.origin,fixture:!!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__),results:await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};")
 assert r['origin']==expected and r['fixture']!=ordinary;results.extend(r['results'])
v={k:r[k]for k in ['at','origin','fixture']};v.update(count=len(results),matching=sum(x['ok']for x in results),results=results)
(E/(name+'-installed-assets.json')).write_text(json.dumps(v,indent=2)+'\n')
failed=[x['path']for x in results if not x['ok']];assert failed==(['.well-known/apple-app-site-association'] if '.well-known/apple-app-site-association' in m else []),failed
print(json.dumps({'count':v['count'],'matching':v['matching'],'origin':expected,'knownFixtureSPARoute':failed}))
