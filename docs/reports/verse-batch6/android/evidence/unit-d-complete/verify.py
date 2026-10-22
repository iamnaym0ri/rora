"""Offline checks of exact Android fixture and in-place preservation receipts."""
import hashlib,json,sys
from pathlib import Path
from zipfile import ZipFile
P=Path(__file__).resolve().parent
ROOT=P.parents[5]
SOURCE=sys.argv[1]
checks=[]
def read(p):return json.loads(p.read_text(encoding="utf-8-sig"))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def check(name,value):checks.append({"name":name,"pass":bool(value)})
fixture=ROOT/'output/b6-unit-b-fixture.apk'
ordinary=ROOT/'output/b6-unit-b-ordinary.apk'
installed=ROOT/'output/b6-d-installed.apk'
for layout in ['switchboard','stage_forward_rail','community_map']:
 for palette in ['foundry','porcelain']:
  key=layout+'-'+palette;r=read(P/(key+'-receipt.json'))
  check(key+': exact build',r['source']==SOURCE and r['fixtureSha256']==sha(fixture))
  check(key+': complete matrix',len(r['results'])==33)
  home=next(c for c in r['results'] if c['name']=='floor-100')
  identity='Kiln Assembly' if palette=='foundry' else 'Open Bench'
  hierarchy={'switchboard':'The Floor','stage_forward_rail':'Conversations','community_map':'Rooms'}[layout]
  check(key+': configured identity and layout hierarchy',home['text'].startswith(identity) and hierarchy in home['text'])
  check(key+': exact Main origin',r['origin']['route']==r['finish']['route'] and abs(r['origin']['scroll']-r['finish']['scroll'])<=1)
  check(key+': history100 anchor',r['history']['count']==100 and abs(r['history']['top']-r['anchor']['top'])<=3)
  for c in r['results']:
   name=key+'-'+c['name'];check(name+': physical capture',(P/(name+'.png')).exists())
   check(name+': no outer movement',c['outer']==0 and c['scale']==1)
   check(name+': bounds/contrast',not c['overflow'] and not c['contrast'] and all(x['bottom']<=c['visible']+2 for x in c.get('overlays',[])))
   if 'keyboard' in c['name']:check(name+': focused field visible',c['cover']>100 and c['field']['rect']['top']>=0 and c['field']['rect']['bottom']<=c['visible']+2)
   if c['name']=='media-100':check(name+': real authorized image bytes',any(x['src'].startswith('blob:') and x['naturalWidth']>1 and x['naturalHeight']>1 for x in c['images']))
   if c['name'].startswith('context-'):
    expected='Member 41-' if 'people' in c['name'] else 'Resource 41-' if 'material' in c['name'] else 'Reference 41-'
    check(name+': populated authority fixture',expected in c['text'])
   if c['name'].startswith(('context-','gif-search-')):check(name+': background inert',c['inert'])
  for size in [100,200]:
   s=read(P/(key+'-immediate-'+str(size)+'-status.json'));i=read(P/(key+'-immediate-'+str(size)+'-inputs.json'))
   c=next(c for c in r['results'] if c['name']=='immediate-back-'+str(size))
   check(key+': immediate Back '+str(size),not s['screen']['keyboardShown'] and c['cover']==0 and 'access' in c['text'].lower() and i['delayAfterTapMs']==0)
  root=read(P/(key+'-root-return.json'))
  check(key+': hardware Back to Main',root['source']==SOURCE and root['floor']['view']=='floor' and root['origin']['route']==root['finish']['route'] and abs(root['origin']['scroll']-root['finish']['scroll'])<=1)
  check(key+': scale restored',all(not v for _,v in read(P/(key+'-scale-restore.json'))['properties']))
for version in ['V1','V2']:
 for palette in ['night','daylight']:
  key=version+'-'+palette+'-100';r=read(P/(key+'-receipt.json'))
  check(key+': carried exact cc fixture',r['source']=='cc028417e444ca52258e8f023723f96ee6345b0c' and r['fixtureSha256']=='537651a68c740cfba2e3dec360dc7f7851e6b0d9ce78f9afcd90dd45969d736c')
  for c in r['results']:
   check(key+' '+c['name'],c['outer']==0 and not c['contrast']['failures'] and all(not x['outside'] and not x['textOutside'] for x in c['rows']))
for size in [100,200]:
 r=read(P/('Creator-main-'+str(size)+'-form.json'))
 rows=[x for x in r['contrast']['rows'] if x['placeholder'] or 'vg-hint' in x['class']]
 check('Q12 contrast '+str(size),len(rows)>=5 and min(x['ratio'] for x in rows)>=4.5)
 receipt=read(P/('Creator-main-'+str(size)+'-receipt.json'))
 check('Q12 exact build '+str(size),receipt['source']==SOURCE and receipt['fixtureSha256']==sha(fixture))
carry=read(P/'source-carry.json')
check('Reader200 unchanged source',carry['current']==SOURCE and all(row['equal'] for row in carry['rows']))
before,after=read(P/'before.json'),read(P/'after.json')
check('account30',before['accountIds']==after['accountIds']==['30'])
check('12 drafts zero actions',len([x for x in after['rows'] if x['type']=='draft'])==12 and not [x for x in after['rows'] if x['type']=='action'])
check('all retained journal rows',before['rows']==after['rows'] and before['journalHash']==after['journalHash'])
old={x['key']:x['hash'] for x in before['localStorage']};new={x['key']:x['hash'] for x in after['localStorage']}
check('recovery/session local storage',all(new.get(k)==v for k,v in old.items()))
old={(x['host'],x['name']):x['hash'] for x in before['cookies']};new={(x['host'],x['name']):x['hash'] for x in after['cookies']}
changes=[k[1] for k in old if old[k]!=new.get(k)]
# XSRF is now a secure session cookie: live WebView proof below is authoritative
# for it, while sign-in/push must retain every durable inventory entry and hash.
durable=lambda rows:{k:v for k,v in rows.items() if k[1]!='XSRF-TOKEN'}
check('sign-in retained, CSRF renewal only',durable(old)==durable(new) and all(x=='XSRF-TOKEN' for x in changes))
live=read(P/'cookie-live.json')['rows'];csrf=[x for x in live if x['name']=='XSRF-TOKEN']
check('live CSRF session remains secure',len(csrf)==1 and csrf[0]['secure'] and csrf[0]['session'])
check('installed exact ordinary APK',sha(installed)==sha(ordinary))
assets=[]
with ZipFile(installed) as a:
 names=[n for n in a.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 check('no fixture hooks',all(b'__B6_DEVICE_FIXTURE__' not in a.read(n) and b'b6-reader-fixture.local' not in a.read(n) for n in names))
 check('ordinary native origin',json.loads(a.read('assets/capacitor.config.json')).get('server',{}).get('hostname','localhost')=='localhost')
 for name in names:
  rel=name.removeprefix('assets/public/');data=a.read(name);native=ROOT/'rora-frontend/android/app/src/main/assets/public'/rel;dist=ROOT/'rora-frontend/dist-mobile'/rel
  assets.append({'path':name,'sha256':hashlib.sha256(data).hexdigest(),'native':native.read_bytes()==data,'vite':dist.read_bytes()==data if dist.exists() else None})
 check('all build assets match',all(x['native'] and x['vite'] is not False for x in assets))
for kind in ['ordinary','fixture']:
 text=(P/(kind+'-final-build.txt')).read_text(encoding='utf-8-sig')
 check(kind+' build/gates',all(x in text for x in ['9561/9561 passed','18/18 checks passed','BUILD SUCCESSFUL']))
 check(kind+' signer','2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (P/('signer-'+kind+'-final.txt')).read_text(encoding='utf-8-sig'))
r=read(P/'ordinary-readback.json');check('ordinary route scale',r['origin']=='https://localhost' and not r['fixture'] and r['scale']==1 and not r['textAdjust'])
f=read(P/'final-status.json');check('safe cleanup',not f['rora']['foreground'] and not f['screen']['keyboardShown'] and not f['forwards'] and not f['lock'])
r={'source':SOURCE,'fixtureSha256':sha(fixture),'ordinarySha256':sha(ordinary),'cookieChanges':changes,'assets':assets,'checks':checks,'passed':sum(x['pass'] for x in checks),'total':len(checks),'failed':[x for x in checks if not x['pass']]}
(P/'verification.json').write_text(json.dumps(r,indent=2)+'\n')
print(json.dumps({k:r[k] for k in ['source','fixtureSha256','ordinarySha256','passed','total','failed']}))
sys.exit(bool(r['failed']))
