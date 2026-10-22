from pathlib import Path
import json,hashlib,zipfile
r=Path(__file__).parent
load=lambda p:json.loads(p.read_text())
b=load(r/'preservation-before.json');a=load(r/'preservation-after.json')
bstore={x['key']:x['hash'] for x in b['localStorage']};astore={x['key']:x['hash'] for x in a['localStorage']}
bcookies={(x['host'],x['name']):x['hash'] for x in b['cookies']};acookies={(x['host'],x['name']):x['hash'] for x in a['cookies']}
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
ordinary=Path('output/b6-f-candidate-ordinary.apk');installed=Path('output/b6-f-installed.apk')
with zipfile.ZipFile(ordinary) as z,zipfile.ZipFile(installed) as q:
 assets=[n for n in z.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 matches={n:sha256==hashlib.sha256(q.read(n)).hexdigest() for n in assets for sha256 in [hashlib.sha256(z.read(n)).hexdigest()]}
v={'productSource':'6416aa4e47820ed51d6bfc86aa70f6529ca07bd0','beforeAt':b['at'],'afterAt':a['at'],'accountBefore':b['accountIds'],'accountAfter':a['accountIds'],'routeAfter':a['route'],'draftsBefore':sum(x['type']=='draft' for x in b['rows']),'draftsAfter':sum(x['type']=='draft' for x in a['rows']),'actionsBefore':sum(x['type']=='action' for x in b['rows']),'actionsAfter':sum(x['type']=='action' for x in a['rows']),'journalEqual':b['journalHash']==a['journalHash'],'journalBefore':b['journalHash'],'journalAfter':a['journalHash'],'rowsEqual':b['rows']==a['rows'],'localStorageChanged':[k for k in set(bstore)|set(astore) if bstore.get(k)!=astore.get(k)],'cookieValuesEqual':bcookies==acookies,'retainedCookiesEqual':all(bcookies.get(k)==acookies.get(k) and k in acookies for k in bcookies if k[1] in ['connect.sid','rora_push_install']),'cookieDifferences':[{'host':k[0],'name':k[1],'beforePresent':k in bcookies,'afterPresent':k in acookies} for k in set(bcookies)|set(acookies) if bcookies.get(k)!=acookies.get(k)],'ordinarySha256':sha(ordinary),'installedSha256':sha(installed),'installedAssets':len(matches),'allInstalledAssetsEqual':all(matches.values()),'fixtureOriginIsolation':load(r/'pre-final-fixture-store.json')==load(r/'post-fixture-store.json'),'notes':'Cookie differences are observations, not a cause claim; no network or account settings were changed. Development candidate, not combined R.'}
expiry=load(r/'expiry-proof.json')
v['documentedExpiry']=expiry['fullRawAfterEqual'] and expiry['sourceEqualBase'] and expiry['beforeHash']==b['journalHash'] and expiry['observedAfterHash']==a['journalHash'] and expiry['survivingRowsUnchanged'] and len(expiry['removed'])==6 and all(x['type']=='draft' and x['expiredAtObservation'] for x in expiry['removed'])
v['survivingRowsUnchanged']=all(x in b['rows'] for x in a['rows'])
(r/'preservation.json').write_text(json.dumps(v,indent=2)+'\n')
(r/'installed-assets.json').write_text(json.dumps(matches,indent=2)+'\n')
print(json.dumps(v,indent=2))
assert v['accountAfter']==['30'] and v['documentedExpiry'] and v['survivingRowsUnchanged'] and v['localStorageChanged']==['rora.recovery.v1'] and v['retainedCookiesEqual'] and v['ordinarySha256']==v['installedSha256'] and v['allInstalledAssetsEqual'] and v['fixtureOriginIsolation']
