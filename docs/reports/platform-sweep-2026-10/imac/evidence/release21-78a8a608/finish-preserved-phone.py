from phone import *
assert read('return location.pathname;')=='/main/feed'
tap(label('Feed'))
d=read(pathlib.Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text());before=json.loads((E/'preinstall-preservation.json').read_text())
bykey={r['key']:r for r in d['rows']};assert all(bykey.get(r['key'])==r for r in before['rows'])
extra=[r for r in d['rows'] if r['key'] not in {r['key'] for r in before['rows']}];assert len(extra)==1 and extra[0]['key']=='draft:aesthetic:1:1:new'
assert d['account']==28 and d['meStatus']==200 and d['path']=='/main/feed' and d['focus']=='BODY' and d['dialogs']==0 and d['durable']['matchesWorking'];assert before['push']==d['push']
(E/'final-preservation.json').write_text(json.dumps(d,indent=2)+'\n');run(I,'screenshot',str(A/'private/final-feed.png'));print(json.dumps({k:d[k] for k in ['at','account','path','journalHash','durable','counts','focus','dialogs']}));print('Original five rows and push hashes exact; only new unresolved sweep draft retained')
