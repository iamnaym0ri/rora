from pathlib import Path
import json,datetime
E=Path(__file__).resolve().parent
records=[]
for p in sorted(E.glob('*.json')):
 try:d=json.loads(p.read_text())
 except:continue
 if isinstance(d,dict) and 'contrastMeasured' in d and 'field' in d and (E/(p.stem+'.png')).exists():records.append({'capture':p.stem,**d})
keyboards=[d for d in records if d.get('cover',0)>100 and d['field']['tag'] in ['INPUT','TEXTAREA']]
keyboard_failures=[{'capture':d['capture'],'outer':d['outer'],'visible':d['visible'],'field':d['field']} for d in keyboards if d['outer']!=0 or d['field']['rect']['top']<0 or d['field']['rect']['bottom']>d['visible']+2]
overflows=[{'capture':d['capture'],'rows':d['overflow']} for d in records if d['overflow']]
icons=[{'capture':d['capture'],'label':i['label'],'ratio':i['ratio']} for d in records for i in d.get('icons',[]) if i['ratio']<3]
returns=[]
for p in sorted(E.glob('*-receipt.json')):
 d=json.loads(p.read_text())
 if 'origin' in d and 'finish' in d:
  returns.append({'fixture':p.stem,'origin':d['origin'],'finish':d['finish'],'pass':d['origin']['path']==d['finish']['path'] and d['origin']['scroll']==d['finish']['scroll'],'historyCount':d.get('history',{}).get('count'),'historyDelta':None if 'anchor' not in d else d['history']['top']-d['anchor']['top']})
preview=[{'capture':d['capture'],'rows':d['preview']['rows'],'popover':d['preview']['popover']} for d in records if 'preview' in d]
q12=[]
for p in E.glob('Creator-*.json'):
 d=json.loads(p.read_text());rows=[r for r in d['contrastRows'] if r['placeholder'] or 'vg-hint' in r['class']];q12.append({'capture':p.stem,'minimum':min([r['ratio'] for r in rows]),'rows':rows})
o={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'client':'445447c031fa76975965d89659258683d954075d','composition':'53a5b800fd63f66220cfc8f811ef4a253e915ca8','nativeCaptureMeasurements':len(records),'nativeKeyboardCaptures':len(keyboards),'outerViolations':[d['capture'] for d in records if d['outer']!=0],'keyboardFailures':keyboard_failures,'profileUnsafeControls':[{'capture':d['capture'],'rows':[r for r in d['rows'] if r.get('tag')=='BUTTON' and (r['r']['top']<44 or r['r']['bottom']>862)]} for d in records if d['capture'].startswith('profile-')],'overflowCaptures':overflows,'iconFailures':icons,'returns':returns,'rootExitReceipts':[json.loads(p.read_text()) for p in sorted(E.glob('extra-*-root-exit.json'))],'readerPreview':preview,'Q12':q12,'limits':['100/200 are isolated CSS text sizes on real phones, not OS settings.','General Hub measurements deliberately do not claim text contrast coverage.','Native writes refused; successful mutations and fault recovery are isolated browser evidence.']}
(E/'native-verification.json').write_text(json.dumps(o,indent=2));print(json.dumps({k:v for k,v in o.items() if k not in ['overflowCaptures','readerPreview']},indent=2)[:1000])
