from pathlib import Path
import json,hashlib
P=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-445447/docs/reports/verse-batch6/android/evidence/unit-d-complete');E=Path(__file__).resolve().parent
read=lambda p:json.loads(p.read_text());checks=[]
def ck(n,v):checks.append({'name':n,'pass':bool(v)})
for layout in ['switchboard','stage_forward_rail','community_map']:
 for palette in ['foundry','porcelain']:
  key=layout+'-'+palette;r=read(P/(key+'-receipt.json'))
  ck(key+'source',r['source']=='bd9b9c9e0d2a222de8ab7f28aa38e15823ef69b6' and r['fixtureSha256']=='330d3ec5b0047e00bd38eaa633a78b526f2777dc9d132f4c68d0fd9c677a01f7')
  ck(key+'matrix',len(r['results'])==33)
  ck(key+'return',r['origin']['route']==r['finish']['route'] and abs(r['origin']['scroll']-r['finish']['scroll'])<=1)
  ck(key+'history',r['history']['count']==100 and abs(r['history']['top']-r['anchor']['top'])<=3)
  for c in r['results']:
   n=key+'-'+c['name'];ck(n+'capture',(P/(n+'.png')).is_file());ck(n+'geometry',not c['overflow'] and c['outer']==0 and c['scale']==1);ck(n+'contrast',not c['contrast'])
   if 'keyboard' in c['name']:ck(n+'field',c['cover']>100 and c['field']['rect']['top']>=0 and c['field']['rect']['bottom']<=c['visible']+2)
   if c['name'].startswith(('context-','gif-search-')):ck(n+'isolation',c['inert'])
  for size in [100,200]:
   st=read(P/(key+'-immediate-'+str(size)+'-status.json'));i=read(P/(key+'-immediate-'+str(size)+'-inputs.json'));ck(key+'immediate'+str(size),not st['screen']['keyboardShown'] and i['delayAfterTapMs']==0)
  rr=read(P/(key+'-root-return.json'));ck(key+'root',rr['origin']['route']==rr['finish']['route'] and abs(rr['origin']['scroll']-rr['finish']['scroll'])<=1)
for size in [100,200]:
 r=read(P/('Creator-main-'+str(size)+'-form.json'));rows=[x for x in r['contrast']['rows'] if x['placeholder'] or 'vg-hint' in x['class']];ck('Q12'+str(size),len(rows)>=5 and min(x['ratio'] for x in rows)>=4.5)
b,a=read(P/'before.json'),read(P/'after.json');ck('preservation',b['accountIds']==a['accountIds']==['30'] and b['rows']==a['rows'] and b['journalHash']==a['journalHash'])
out={'scope':'Independent re-evaluation of supplied native receipts; APK hash/signature claims carried from Android, APK not locally available','checks':checks,'passed':sum(x['pass'] for x in checks),'total':len(checks),'failures':[x for x in checks if not x['pass']]};(E/'android-independent.json').write_text(json.dumps(out,indent=2));print({k:out[k] for k in ['passed','total','failures']})
assert not out['failures']
