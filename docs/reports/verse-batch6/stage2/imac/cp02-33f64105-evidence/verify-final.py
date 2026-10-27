from phone import *
b=json.loads((A/'private/preservation-preinstall.json').read_text())
a=read((E/'preservation.js').read_text());(A/'private/preservation-final.json').write_text(json.dumps(a,indent=2))
checks={'sameAuthenticatedAccount':a['account']==b['account']==28 and a['meStatus']==200,'allRowsExact':a['rows']==b['rows'],'journalExact':a['journalHash']==b['journalHash'],'durableExact':a['durable']['matchesWorking'] and a['durable']['hash']==b['journalHash'],'pushUnchanged':a['push']==b['push'],'ordinaryOrigin':a['origin']=='capacitor://app.rorasocial.com','safeFeed':a['path']=='/main/feed' and a['dialogs']==0,'keyboardDismissed':a['viewport']['height']==a['viewport']['vvHeight'] and a['viewport']['offsetTop']==0}
r={'at':a['at'],'beforeAt':b['at'],'checks':checks,'pass':all(checks.values()),'account':a['account'],'counts':a['counts'],'journalSha256':a['journalHash'],'path':a['path'],'viewport':a['viewport']}
(E/'preservation-final-receipt.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));assert r['pass']
entries=list(json.loads((A.parent.parent/'docs/reports/verse-batch6/stage2/imac/cp02-33f64105-evidence/ordinary-assets.json').read_text())['files'].items());results=[]
for i in range(0,len(entries),12):
 d=read('const m='+json.dumps(dict(entries[i:i+12]))+''';return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__CP02_FIXTURE__,results:await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const b=await r.arrayBuffer();const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};''')
 assert d['origin']=='capacitor://app.rorasocial.com' and not d['fixture'];results.extend(d['results']);assert all(x['ok'] for x in d['results'])
 print('assets',len(results),flush=True)
r={'at':d['at'],'origin':d['origin'],'fixture':d['fixture'],'count':len(results),'matching':sum(x['ok']for x in results),'results':results}
(E/'ordinary-installed-assets.json').write_text(json.dumps(r,indent=2));print('Installed ordinary assets',r['matching'],'/',r['count'],flush=True)
