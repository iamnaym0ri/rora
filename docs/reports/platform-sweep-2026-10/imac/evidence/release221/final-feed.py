from phone import *
tap(label('Back to Main'));time.sleep(.4);tap(label('Feed'))
time.sleep(.5)
body=pathlib.Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text()
d=read(body);assert d['path']=='/main/feed' and d['account']==28 and d['dialogs']==0
(E/'final-preservation.json').write_text(json.dumps(d,indent=2)+'\n')
run(I,'screenshot',str(A/'private'/'final-feed.png'))
print(json.dumps({k:d[k] for k in ['at','path','account','meStatus','counts','journalHash','durable','focus','dialogs']}))
