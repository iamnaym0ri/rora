from phone import *
# Structural Exit is route navigation only; the membership Leave dialog was cancelled.
assert read("return !window.__parityOptout && !document.querySelector('[role=dialog],[role=alertdialog]');")
run(I,'source','--out',str(A/'private/ordinary-menu-tree.json'))
tap(label('Exit Verse'))
time.sleep(.3)
d=read("const r=await fetch('https://api.rorasocial.com/rora/main/verses/joined-list',{credentials:'include'});const d=await r.json();const rows=Array.isArray(d)?d:(d.joined||d.verses||d.items||[]);const m=rows.find(v=>Number(v.verseId??v.verse_id??v.id)===219);return {at:new Date().toISOString(),path:location.pathname,outer:scrollY,joinedStatus:r.status,memberStillJoined:!!m,subaccountId:m?.subaccountId??m?.subaccount_id??null,probeGone:!window.__parityOptout};")
(E/'ordinary-exit.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d));assert d['path']=='/main/verses' and d['memberStillJoined']
tap(label('Feed'))
time.sleep(.3)
p=read(pathlib.Path('docs/reports/platform-sweep-2026-10/imac/evidence/release1-attempt3/preservation.js').read_text())
(E/'final-preservation.json').write_text(json.dumps(p,indent=2)+'\n')
base=json.loads((E/'preinstall-preservation.json').read_text())
for key in ['account','journalHash','rows','push']:assert base[key]==p[key],key
assert p['durable']['matchesWorking'] and p['account']==28 and p['path']=='/main/feed' and p['focus']=='BODY' and p['dialogs']==0
assert read("return !window.__parityOptout && !document.querySelector('[role=alertdialog]');")
run(I,'screenshot',str(A/'private/final-feed.png'))
print(json.dumps({k:p[k] for k in ['at','path','account','journalHash','counts','focus','dialogs']}))
