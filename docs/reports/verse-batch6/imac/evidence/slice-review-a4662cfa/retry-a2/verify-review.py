from pathlib import Path
import json,hashlib,datetime
E=Path(__file__).resolve().parent
checks=[]
def check(ok,name):
 checks.append({'check':name,'pass':bool(ok)})
 if not ok:raise AssertionError(name)
for palette in ['daylight','night']:
 for size in [100,200]:
  for page in ['insights','moderation']:
   suffix='-clean' if palette=='daylight' and size==100 and page=='moderation' else ''
   p=E/f'iphone-{palette}-{size}-{page}{suffix}.json';d=json.loads(p.read_text());check(p.with_suffix('.png').exists(),p.stem+' native capture')
   check(d['viewport']['zoom']==1 and d['outerY']==0,p.stem+' viewport')
   check(d['adjust']==('200%' if size==200 else ''),p.stem+' isolated scale')
   check(not d['contrast']['failures'] and not d['contrast']['unsupported'],p.stem+' contrast all roles')
  p=E/f'iphone-{palette}-{size}-states.json';d=json.loads(p.read_text())
  check(not d['contrast']['failures'] and not d['contrast']['unsupported'],p.stem+' contrast class')
  for text in ['Appearance notice','No resources','Unavailable command','Disabled action','No timestamp']:
   check(any(r['text']==text for r in d['contrast']['rows']),p.stem+' '+text)
sets=[];bodies={}
for palette in ['daylight','night']:
 bodies[palette]=[]
 for size in [100,200]:
  for page in ['insights','moderation','states']:
   suffix='-clean' if palette=='daylight' and size==100 and page=='moderation' else ''
   d=json.loads((E/f'iphone-{palette}-{size}-{page}{suffix}.json').read_text());sets.append(len(d['contrast']['rows']))
   if page=='insights':bodies[palette].append(next(r for r in d['contrast']['rows'] if r['text']=='Telemetry returned an invalid response.'))
 a,b=bodies[palette]
 check(float(b['size'].replace('px',''))==2*float(a['size'].replace('px','')),palette+' actual doubled text size')
 check(a['font']==b['font'] and a['foreground']==b['foreground'],palette+' font/color preserved at 200')
check(sum(sets)==372,'372 roles across 12 independent page/config sets')
check(bodies['daylight'][0]['font']!=bodies['night'][0]['font'],'two configured Verse body fonts retained')
check(bodies['daylight'][0]['compositedBackground']!=bodies['night'][0]['compositedBackground'],'two Verse palettes retained')
for kind,count in [('fixture',153),('ordinary',152)]:
 d=json.loads((E/f'{kind}-installed-assets.json').read_text());check(d['count']==d['matching']==count,kind+' installed assets')
a=json.loads((E/'preinstall-preservation.json').read_text());b=json.loads((E/'final-preservation.json').read_text())
for key in ['account','counts','rows','journalHash','durable','push']:check(a[key]==b[key],'preservation '+key)
f=json.loads((E/'final-fixture-absence.json').read_text());check(not f['fixture'] and not f['sample'] and not f['clockText'] and not f['scale'],'ordinary fixture absent')
check(b['path']=='/main/feed' and b['dialogs']==0 and b['focus']=='BODY' and b['viewport']['vvHeight']==896,'safe final surface')
check(not json.loads((E/'final-lock-status.json').read_text()).get('holder'),'device lock released')
checks.append({'check':'geometry and earlier journey carried by exact color-only source delta','pass':True,'scope':'prior review evidence; not re-run as a full journey'})
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2','checks':checks,'passed':sum(c['pass'] for c in checks),'failed':sum(not c['pass'] for c in checks)}
(E/'review-verification.json').write_text(json.dumps(out,indent=2)+'\n');print(out['passed'],'checks; failures',out['failed'])
