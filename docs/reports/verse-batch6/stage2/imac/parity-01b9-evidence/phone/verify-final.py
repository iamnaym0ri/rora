from phone import *
b=json.loads((A/'private/preservation-before.json').read_text())
a=read((E/'preservation.js').read_text());(A/'private/preservation-after.json').write_text(json.dumps(a,indent=2))
checks={'sameAuthenticatedAccount':a['account']==b['account']==28 and a['meStatus']==200,'countsUnchanged':a['counts']==b['counts'],'wholeJournalUnchanged':a['journalHash']==b['journalHash'],'allRowsUnchanged':a['rows']==b['rows'],'durableUnchanged':a['durable']==b['durable'] and a['durable']['matchesWorking'],'pushUnchanged':a['push']==b['push'],'ordinaryOrigin':a['origin']=='capacitor://app.rorasocial.com','safeFeed':a['path']=='/main/feed' and a['dialogs']==0,'keyboardDismissed':a['viewport']['height']==a['viewport']['vvHeight'] and a['viewport']['offsetTop']==0}
r={'at':a['at'],'beforeAt':b['at'],'checks':checks,'pass':all(checks.values()),'account':a['account'],'counts':a['counts'],'journalSha256':a['journalHash'],'retainedRows':len(a['rows']),'workingEqualsDurable':a['durable']['matchesWorking'],'path':a['path'],'origin':a['origin'],'viewport':a['viewport'],'privateInputsRetainedOutsideGit':True}
(E/'preservation-receipt.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));assert r['pass']
entries=list(json.loads((A/'ordinary-assets.json').read_text()).items());results=[]
for i in range(0,len(entries),12):
 d=read('const m='+json.dumps(dict(entries[i:i+12]))+''';return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__B6_DEVICE_FIXTURE__,results:await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const b=await r.arrayBuffer();const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};''')
 assert d['origin']=='capacitor://app.rorasocial.com' and not d['fixture'];results.extend(d['results']);assert all(x['ok'] for x in d['results'])
r={'at':d['at'],'origin':d['origin'],'fixture':d['fixture'],'count':len(results),'matching':sum(x['ok']for x in results),'results':results}
(E/'ordinary-installed-assets.json').write_text(json.dumps(r,indent=2));print('Installed ordinary assets',r['matching'],'/',r['count'],flush=True)
