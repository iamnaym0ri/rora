"""Independent offline inspection of source-bound Android geometry receipts.
Original artifact/evidence hashes carried from #671; no new device claim.
"""
from pathlib import Path
import json,subprocess
E=Path(__file__).resolve().parent
R=Path('/Users/josh/Projects/rora-main-b4')
A=R/'.b6-builds/unit-c-56504e6f-evidence/docs/reports/verse-batch6/android/evidence'
checks=[];caps=[]
def ck(n,v):checks.append({'check':n,'pass':bool(v)})
for kind in ['unit-c-final-phone','unit-c-scope-copy']:
 for p in sorted((A/kind).glob('*-receipt.json')):
  d=json.loads(p.read_text());
  if 'results' not in d:continue
  ck(p.name+' source',d['source'] in ['31d2dd6e5bf67067afd2cccc5ab553f78a8f3de6','7fdf96a10b2ce7f9f47c60c7082cb417f0a49865'])
  for s in d['results']:
   name=p.name.replace('-receipt.json','-')+s['name'];caps.append(kind+'/'+name)
   ck(name+' image',(p.parent/(name+'.png')).is_file());ck(name+' outer',s['outer']==0);ck(name+' horizontal',not s['failures'])
   if 'keyboard' in s['name']:ck(name+' focused above keyboard',s['viewport']['keyboardCover']>100 and s['field']['bottom']<=s['viewport']['visible']+2)
   ck(name+' header',all(not h['rect']['height'] or h['rect']['top']>=h['frame']['top']-1 and h['rect']['bottom']<=h['frame']['bottom']+1 for h in s['header']))
   if not p.name.startswith('Creator'):
    failures=[r for r in s['contrast']['failures'] if not r.get('disabled') and not any('rd-avatar-preview' in c['class'] for c in r['chain'])]
    ck(name+' contrast',not failures and not s['contrast']['unsupported'])
   if s.get('legacy'):
    b=s['legacy'];ck(name+' legacy bottom',abs(b['sheet']['bottom']-s['frame']['bottom']+b['safeBottom'])<=1);ck(name+' Close glyph',b['glyph']['top']>=b['close']['top']-1 and b['glyph']['bottom']<=b['close']['bottom']+1)
ck('C2 home/runtime/position carry',not subprocess.check_output(['git','diff','68492bf30','56504e6f','--name-only','--','rora-frontend/src/blocks/features/reader/roots','rora-frontend/src/blocks/features/reader/useReaderPosition.js','rora-frontend/src/blocks/features/reader/useReaderRuntime.js'],cwd=R,text=True).strip())
for family in ['unit-c-device','unit-c-final-phone']:
 d=json.loads((A/family/'verification.json').read_text());ck(family+' supplied checks',d['passed']==d['total'] and not d.get('failed',[]))
out={'source':'56504e6f18b1e0e69a543ab235a31d847904b66e','captures':len(caps),'checks':checks,'passed':sum(x['pass'] for x in checks),'total':len(checks),'failed':[x for x in checks if not x['pass']]}
(E/'android-independent.json').write_text(json.dumps(out,indent=2));print({k:v for k,v in out.items() if k!='checks'})
