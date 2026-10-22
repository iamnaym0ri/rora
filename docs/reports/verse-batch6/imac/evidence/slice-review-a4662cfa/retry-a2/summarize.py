from pathlib import Path
import json,hashlib,datetime
E=Path(__file__).resolve().parent
rows=[]
for p in sorted(E.glob('iphone-*.json')):
 d=json.loads(p.read_text())
 if 'contrast' not in d:continue
 c=d['contrast']; png=p.with_suffix('.png')
 if not png.exists():continue
 rows.append({'file':p.name,'capture':png.name,'sha256':hashlib.sha256(png.read_bytes()).hexdigest(),'path':d['path'],'adjust':d['adjust'],'viewport':d['viewport'],'outerY':d['outerY'],'roles':len(c['rows']),'minRatio':min(x['ratio'] for x in c['rows']),'contrastFailures':c['failures'],'unsupported':c['unsupported'],'geometryScope':'unchanged source; prior containment pass carried; native screenshot inspection this round','fonts':sorted(set(x['font'] for x in c['rows'])),'stateScroll':d['sample']})
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'a4662cfa6fda4b5117abdebb01bfd3ccd45fb9e2','composition':'b77481c66b2d55e2f8064bde799d6760c5d2048b','scaleMethod':'isolated CSS webkitTextSizeAdjust 100/200 on physical iPhone; pageZoom1; not OS font gesture','surfaces':rows,'captureCount':len(rows),'allRoleSamples':sum(x['roles'] for x in rows),'minRatio':min([x['minRatio'] for x in rows],default=None)}
(E/'iphone-verification.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({k:v for k,v in out.items() if k!='surfaces'}))
for r in rows:
 if r['contrastFailures'] or r['unsupported']:print('CHECK',r['file'],len(r['contrastFailures']),len(r['unsupported']))
