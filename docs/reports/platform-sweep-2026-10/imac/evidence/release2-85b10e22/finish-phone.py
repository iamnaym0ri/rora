from phone import *
tap(label('Feed'))
body=pathlib.Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text();d=read(body)
(E/'final-preservation.json').write_text(json.dumps(d,indent=2)+'\n');a=json.loads((E/'preinstall-preservation.json').read_text())
assert d['account']==28 and d['meStatus']==200 and d['path']=='/main/feed' and d['focus']=='BODY' and d['dialogs']==0
for k in ['rows','journalHash','durable','counts']:assert a[k]==d[k],k
assert d['durable']['matchesWorking']
run(I,'screenshot',str(A/'private/final-feed.png'))
print(json.dumps({k:d[k] for k in ['at','account','path','meStatus','journalHash','counts','focus','dialogs']}));print('push hash equality: '+str(a['push']==d['push']))
