from phone import *
b=json.loads((A/'private/preservation-before.json').read_text())
prior=json.loads((A/'private/preservation-after.json').read_text())
expiry=json.loads((E/'expiry-proof.json').read_text());assert expiry['pass']
a=read((E/'preservation.js').read_text());(A/'private/preservation-final.json').write_text(json.dumps(a,indent=2))
checks={'sameAuthenticatedAccount':a['account']==b['account'] and a['meStatus']==200,'remainingRowsExact':a['rows']==prior['rows'] and all(r in b['rows']for r in a['rows']),'expectedExistingExpiryOnly':a['journalHash']==expiry['expectedAfterHash'],'durableMatchesExpected':a['durable']['matchesWorking'] and a['durable']['hash']==expiry['expectedAfterHash'],'pushUnchanged':a['push']==b['push'],'ordinaryOrigin':a['origin']=='capacitor://app.rorasocial.com','safeFeed':a['path']=='/main/feed' and a['dialogs']==0,'keyboardDismissed':a['viewport']['height']==a['viewport']['vvHeight'] and a['viewport']['offsetTop']==0}
r={'at':a['at'],'beforeAt':b['at'],'checks':checks,'pass':all(checks.values()),'account':a['account'],'beforeCounts':b['counts'],'counts':a['counts'],'journalSha256':a['journalHash'],'retainedRows':len(a['rows']),'workingEqualsDurable':a['durable']['matchesWorking'],'strictRawJournalEquality':False,'disposition':'one draft expired before baseline under unchanged 7dayTTL; exact-source in-memory retainAccount equals actual final journal; strict failure retained','expiryProof':'expiry-proof.json','path':a['path'],'origin':a['origin'],'viewport':a['viewport'],'privateInputsRetainedOutsideGit':True}
(E/'preservation-final-receipt.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2));assert r['pass']
entries=list(json.loads((A/'ordinary-assets.json').read_text()).items());results=[]
for i in range(0,len(entries),12):
 d=read('const m='+json.dumps(dict(entries[i:i+12]))+''';return {at:new Date().toISOString(),origin:location.origin,fixture:!!window.__B6_DEVICE_FIXTURE__,results:await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const b=await r.arrayBuffer();const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};''')
 assert d['origin']=='capacitor://app.rorasocial.com' and not d['fixture'];results.extend(d['results']);assert all(x['ok'] for x in d['results'])
r={'at':d['at'],'origin':d['origin'],'fixture':d['fixture'],'count':len(results),'matching':sum(x['ok']for x in results),'results':results}
(E/'ordinary-installed-assets.json').write_text(json.dumps(r,indent=2));print('Installed ordinary assets',r['matching'],'/',r['count'],flush=True)
