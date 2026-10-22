"""Independent assertions over saved physical capture supplements, not simulated input."""
from pathlib import Path
import json
E=Path(__file__).resolve().parent
rows=[];keyboard=[];clipped=[];targets=[];isolation=[]
for p in sorted(E.glob('*.json')):
 try:d=json.loads(p.read_text())
 except:continue
 if not isinstance(d,dict) or not all(k in d for k in ['outer','viewport','elements','active','fixture']):continue
 row={'capture':p.stem,'outerZero':d['outer']=={'x':0,'y':0},'zoomOne':d['viewport']['scale']==1,'fixture':d['fixture']}
 rows.append(row)
 if p.stem.startswith(('V1-','V2-','unbound-')) and any(e['selector'] in ['.rd-studio-page','.rd-design-page'] and not e['inert'] for e in d['elements']):
  bg=[e for e in d['elements'] if e['selector'] in ['.rd-ink','.rd-scroll']]
  isolation.append({'capture':p.stem,'backgroundCount':len(bg),'allInert':bool(bg) and all(e['inert'] for e in bg)})
 if p.stem in ['V2-night-100-preview','V1-night-200-preview','unbound-daylight-200-editor','broad-daylight-100-home','room-daylight-200-home']:
  for b in d['controls']:
   rect=b['rect']
   if b['tag']=='BUTTON' and not b['inert'] and not b['disabled'] and 0<=rect['y']<d['viewport']['visibleHeight']:
    targets.append({'capture':p.stem,'label':b['label'],'text':b['text'],'width':rect['w'],'height':rect['h'],'minimum44':rect['w']>=43.9 and rect['h']>=43.9})
 if 'keyboard' in p.stem:
  a=d['active'];v=d['viewport'];keyboard.append({'capture':p.stem,'tag':a['tag'],'label':a.get('label'),'bottom':a['rect']['bottom'],'visibleHeight':v['visibleHeight'],'top':a['rect']['y'],'outerZero':row['outerZero'],'contained':a['tag'] in ['INPUT','TEXTAREA'] and a['rect']['bottom']<=v['visibleHeight'] and a['rect']['y']>=0 and v['visibleHeight']<v['height']})
 for el in d['elements']:
  if el['selector'] in ['.dsx-truth','.dsx-scope']:
   clipped.append({'capture':p.stem,'selector':el['selector'],'width':el['clientWidth'],'contentWidth':el['scrollWidth'],'text':el['text']})
events=[json.loads(l) for l in (E/'native-events.jsonl').read_text().splitlines()];returns=[];last=None;starts=[]
for e in events:
 if e.get('locate')=="document.querySelectorAll('.rd-work-open')[4]" and e.get('target',{}).get('ok'):last=e['target']
 if e.get('capture','').startswith('room-') and e['capture'].endswith('-returned'):
  d=json.loads((E/(e['capture']+'.json')).read_text());actual=next(x['scrollTop'] for x in d['elements'] if x['selector']=='.rd-scroll');returns.append({'capture':e['capture'],'before':last['scrollTop'] if last else None,'after':actual,'same':bool(last) and abs(last['scrollTop']-actual)<1})
for p in sorted(E.glob('*-work.json')):
 d=json.loads(p.read_text());a=[x for x in d.get('elements',[]) if x['selector']=='.rd-scroll'];starts.append({'capture':p.stem,'scrollTop':[x['scrollTop'] for x in a],'atStart':bool(a) and all(x['scrollTop']==0 for x in a)})
r={'workStarts':starts,'captureCount':len(rows),'captureChecks':rows,'keyboardCount':len(keyboard),'keyboard':keyboard,'roomReturn':returns,'sampledTargets':targets,'editorIsolation':isolation,'failures':[x for x in rows if not all(x[k] for k in ['outerZero','zoomOne','fixture'])]+[x for x in keyboard if not x['contained']]+[x for x in returns if not x['same']]+[x for x in targets if not x['minimum44']]+[x for x in isolation if not x['allInert']]+[x for x in starts if not x['atStart']]}
(E/'native-verification.json').write_text(json.dumps(r,indent=2));(E/'preview-clipping.json').write_text(json.dumps(clipped,indent=2));print(json.dumps({k:r[k] for k in ['captureCount','keyboardCount','roomReturn','failures']},indent=2))
