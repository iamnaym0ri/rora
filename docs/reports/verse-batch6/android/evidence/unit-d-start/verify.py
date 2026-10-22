"""Offline source, physical evidence and preservation receipt. No device writes."""
import hashlib, json, subprocess
from pathlib import Path
from zipfile import ZipFile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='0dbc5d11a39d6d02930b22339b5ccfdb62b05f87'
MATRIX_SOURCE='1c6cee06b84f64d41728bc1843f94ebee9cee033'
BASE='56504e6f18b1e0e69a543ab235a31d847904b66e'
FIXTURE='2d2eb9f801912eb93600b0bd83ad837fe88679d7134e41b50ba7481677009805'
MATRIX_FIXTURE='84aca3e81e2532799a7db24f31c67a8c3e40f2abf11c548a2c670db2eed518b7'
checks=[]; matrix=[]
def check(name,value): checks.append({'name':name,'pass':bool(value)})
def read(path): return json.loads(path.read_text(encoding='utf-8-sig'))
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT,text=True,encoding='utf-8').strip()
def painted(row): return not any(float(c['opacity'])==0 for c in row['chain'])

for layout in ['switchboard','stage_forward_rail','community_map']:
 for palette in ['foundry','porcelain']:
  key=layout+'-'+palette; receipt=read(HERE/(key+'-receipt.json'))
  check(key+': exact source and fixture',receipt['source']==(SOURCE if layout=='community_map' else MATRIX_SOURCE) and receipt['fixtureSha256']==(FIXTURE if layout=='community_map' else MATRIX_FIXTURE))
  check(key+': native cleanup through existing Menu Exit',receipt['finish']['route'].startswith('/main/'))
  check(key+': 9 captures',len(receipt['results'])==9)
  if layout=='community_map':
   origin=receipt['channelOrigin'];returned=next(r['floor'] for r in receipt['results'] if r['name']=='floor-return-100')
   check(key+': later room restored',origin['room']=='Community' and origin['scroll']>100 and abs(origin['scroll']-returned)<1)
  for size in ['100','200']:
   scale=read(HERE/(key+'-matrix-scale-'+size+'.json'))
   check(key+': isolated '+size,scale['origin']=='https://b6-reader-fixture.local' and scale['measuredPx']==int(size)*.16 and scale['viewport']['scale']==1 and not scale['systemSettingsChanged'])
  check(key+': scale restored',all(not value for _,value in read(HERE/(key+'-matrix-scale-restore.json'))['properties']))
  roles=[]; fields=[]; boxes=0; unpainted=0
  for r in receipt['results']:
   name=key+'-'+r['name']
   check(name+': capture exists',(HERE/(name+'.png')).is_file())
   check(name+': contained',not r['failures'])
   check(name+': outer held',r['outer']==0 and r['viewport']['scale']==1)
   visible=[row for row in r['contrast']['rows'] if painted(row) and not row['disabled']]
   unpainted+=sum(not painted(row) for row in r['contrast']['rows'])
   check(name+': painted enabled text AA',all(row['ratio']>=4.5 for row in visible))
   check(name+': supported composites',not r['contrast']['unsupported'])
   roles.extend(visible); boxes+=len(r['rows'])
   if 'keyboard' in r['name']:
    check(name+': native keyboard and field',r['viewport']['visible']<600 and r['focused'] in ['INPUT','TEXTAREA'] and r['field']['bottom']<=r['viewport']['visible']+2)
    if 'composer' in r['name']:check(name+': Send visible',r['send']['bottom']<=r['viewport']['visible']+2)
    fields.append({'surface':r['name'],'fieldBottom':r['field']['bottom'],'sendBottom':r.get('send',{}).get('bottom'),'visible':r['viewport']['visible']})
  matrix.append({'layout':layout,'palette':palette,'captures':len(receipt['results']),'boxes':boxes,'paintedEnabledRoles':len(roles),'unpaintedExcluded':unpainted,'minContrast':min(row['ratio'] for row in roles),'fields':fields})

before=read(HERE/'before.json');after=read(HERE/'after.json')
check('account30 retained',before['accountIds']==after['accountIds']==['30'])
check('12 drafts zero actions',len(after['rows'])==12 and all(r['type']=='draft' for r in after['rows']))
check('journal unchanged',before['journalHash']==after['journalHash'])
check('every retained row unchanged',before['rows']==after['rows'])
check('local durable values unchanged',sorted(before['localStorage'],key=lambda r:r['key'])==sorted(after['localStorage'],key=lambda r:r['key']))
old={(r['host'],r['name']):r['hash'] for r in before['cookies']};new={(r['host'],r['name']):r['hash'] for r in after['cookies']}
changes=[name for name in old if old[name]!=new.get(name)]
check('sign-in and push cookie hashes retained',all(name[1] in ['XSRF-TOKEN','csrf-token','csrf','__cf_bm'] for name in changes))
live=read(HERE/'cookie-live.json')['rows']
check('live sign-in retained',any(c['name']=='connect.sid' and c['hash']==old.get((c['host'],c['name'])) for c in live))
check('secure CSRF session present',any(c['name']=='XSRF-TOKEN' and c['secure'] and c['session'] for c in live))

ordinary=ROOT/'output/b6-unit-b-ordinary.apk';installed=ROOT/'output/b6-unit-d-installed.apk'
check('ordinary installed APK exact',sha(ordinary)==sha(installed))
assets=[]
with ZipFile(installed) as archive:
 names=[n for n in archive.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 check('fixture hooks absent',all(b'__B6_DEVICE_FIXTURE__' not in archive.read(n) and b'b6-reader-fixture.local' not in archive.read(n) for n in names))
 check('ordinary hostname',json.loads(archive.read('assets/capacitor.config.json')).get('server',{}).get('hostname','localhost')=='localhost')
 check('running scripts packaged',all('assets/public/'+url.split('https://localhost/')[1] in names for url in after['scripts'] if url.startswith('https://localhost/')))
 for name in names:
  relative=name.removeprefix('assets/public/'); data=archive.read(name)
  native=ROOT/'rora-frontend/android/app/src/main/assets/public'/relative;dist=ROOT/'rora-frontend/dist-mobile'/relative
  assets.append({'path':name,'sha256':hashlib.sha256(data).hexdigest(),'matchesNative':native.read_bytes()==data,'matchesDist':dist.read_bytes()==data if dist.is_file() else None})
 check('all installed assets match native sync',all(a['matchesNative'] for a in assets))
 check('all Vite assets match',all(a['matchesDist'] is not False for a in assets))
readback=read(HERE/'ordinary-readback.json')
check('ordinary fixture and scale cleared',readback['origin']=='https://localhost' and not readback['fixture'] and readback['scale']==1 and not readback['textAdjust'])
for kind in ['ordinary','fixture']:
 log=(HERE/(kind+'-return-build.txt')).read_text(encoding='utf-8-sig')
 check(kind+': mandatory gate and build',all(s in log for s in ['9568/9568 passed','18/18 checks passed','BUILD SUCCESSFUL']))
 check(kind+': signer retained','2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (HERE/('signer-'+kind+'.txt')).read_text(encoding='utf-8-sig'))
final=read(HERE/'final-status.json')
check('safe finish',not final['rora']['foreground'] and not final['screen']['keyboardShown'] and not final['forwards'] and not final['lock'])
delta=git('diff','--name-only',BASE,SOURCE,'--','rora-frontend/src').splitlines()
check('only Channel Hub product code changed',len(delta)==5 and all(p.startswith('rora-frontend/src/blocks/features/channel-hub/') for p in delta))
check('matrix carry changes only recipe focus recovery',git('diff','--name-only',MATRIX_SOURCE,SOURCE,'--','rora-frontend/src').splitlines()==['rora-frontend/src/blocks/features/channel-hub/presentation/ChannelHubPresentationHost.jsx'])
for path in ['rora-frontend/android','rora-frontend/ios','backend-logic','shared','rora-admin-portal']:
 check(path+': source equal to Unit C',git('rev-parse',SOURCE+':'+path)==git('rev-parse',BASE+':'+path))
result={'source':SOURCE,'unitCSource':BASE,'fixtureSha256':FIXTURE,'ordinarySha256':sha(ordinary),'matrix':matrix,'assets':assets,'cookieChanges':changes,'productDelta':delta,'checks':checks,'passed':sum(c['pass'] for c in checks),'total':len(checks),'failed':[c for c in checks if not c['pass']]}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:result[k] for k in ['passed','total','failed','cookieChanges']}))
raise SystemExit(bool(result['failed']))
