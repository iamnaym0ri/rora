"""Offline receipt checks only: no device or service connection."""
import json, hashlib, subprocess
from pathlib import Path
from zipfile import ZipFile
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[5]
SOURCE='7fdf96a10b2ce7f9f47c60c7082cb417f0a49865'
DELIVERY_SOURCE='31d2dd6e5bf67067afd2cccc5ab553f78a8f3de6'
APK='a4af74fa5a3a38bd5ae7b64ecfc773e916cd00ab707e7f36cd3f966cc75a3dc5'
DELIVERY_FIXTURE='a08f2733a869a60edd04d70a3ca9438306383c30dd81926119b10137a2f366a7'
FIXTURE='a92106b513dc147db6ea063d1f9d14775211be5feb09726187150c8a86251bcb'
checks=[];matrix=[]
def check(name,value):checks.append({'name':name,'pass':bool(value)})
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for version in ['V2','V1','unbound']:
 for palette in ['daylight','night']:
  for scale in ['100','200']:
   key=f'{version}-{palette}-{scale}';receipt=read(HERE/(key+'-receipt.json'))
   check(key+': source',receipt['source']==(DELIVERY_SOURCE if version=='unbound' else SOURCE) and receipt['fixtureSha256']==(DELIVERY_FIXTURE if version=='unbound' else FIXTURE))
   check(key+': Main exit',receipt['finish']['route'].startswith('/main/'))
   probe=read(HERE/(key+f'-scale-{scale}.json'))
   check(key+': isolated scale',probe['origin']=='https://b6-reader-fixture.local' and probe['measuredPx']==int(scale)*.16 and probe['viewport']['scale']==1 and not probe['systemSettingsChanged'])
   check(key+': scale restored',all(not v for _,v in read(HERE/(key+'-scale-restore.json'))['properties']))
   roles=[];boxes=0;fields=[]
   for result in receipt['results']:
    name=key+'-'+result['name'];check(name+': captured',(HERE/(name+'.png')).is_file())
    check(name+': contained',not result['failures']);check(name+': outer held',result['outer']==0)
    check(name+': header contained',all(not h['rect']['height'] or (h['rect']['top']>=h['frame']['top']-1 and h['rect']['bottom']<=h['frame']['bottom']+1) for h in result['header']))
    check(name+': text AA',not result['contrast']['failures']);check(name+': no unsupported composite',not result['contrast']['unsupported'])
    roles += [r for r in result['contrast']['rows'] if not r['disabled'] and not any('dsx-specbox' in c['class'] or 'dsx-sr' in c['class'] for c in r['chain'])]
    if result.get('legacy'):
     b=result['legacy'];check(name+': legacy fills visible region',abs(b['sheet']['bottom']-result['frame']['bottom']+b['safeBottom'])<=1)
     check(name+': legacy Close glyph contained',b['glyph']['top']>=b['close']['top']-1 and b['glyph']['bottom']<=b['close']['bottom']+1)
    boxes+=len(result['rows'])
    if result['name']=='keyboard':
     check(name+': real keyboard',result['viewport']['keyboardCover']>100)
     check(name+': focused field visible',result['field']['bottom']<=result['viewport']['visible']+2)
     fields.append({'bottom':result['field']['bottom'],'visible':result['viewport']['visible']})
   matrix.append({'version':version,'palette':palette,'scale':scale,'captures':len(receipt['results']),'boxes':boxes,'roles':len(roles),'minimumContrast':min(r['ratio'] for r in roles),'fields':fields})
scope=HERE.parent/'unit-c-scope-copy'
for palette in ['daylight','night']:
 for scale in ['100','200']:
  key=f'V2-{palette}-{scale}';receipt=read(scope/(key+'-receipt.json'))
  check('scope '+key+': source',receipt['source']==DELIVERY_SOURCE and receipt['fixtureSha256']==DELIVERY_FIXTURE)
  check('scope '+key+': Main exit',receipt['finish']['route'].startswith('/main/'))
  check('scope '+key+': scale restored',all(not v for _,v in read(scope/(key+'-scale-restore.json'))['properties']))
  for result in receipt['results']:
   name='scope '+key+'-'+result['name']
   check(name+': captured',(scope/(key+'-'+result['name']+'.png')).is_file())
   check(name+': contained',not result['failures'])
   check(name+': outer held',result['outer']==0)
   check(name+': body text AA (decorative aria-hidden avatar initial excluded)',not [r for r in result['contrast']['failures'] if not any('rd-avatar-preview' in c['class'] for c in r['chain'])] and not result['contrast']['unsupported'])
   if 'keyboard' in result['name']:check(name+': input visible',result['viewport']['keyboardCover']>100 and result['field']['bottom']<=result['viewport']['visible']+2)
for scale in ['100','200']:
 key=f'Creator-main-{scale}';receipt=read(HERE/(key+'-receipt.json'))
 check(key+': source',receipt['source']==DELIVERY_SOURCE and receipt['fixtureSha256']==DELIVERY_FIXTURE)
 check(key+': scale restored',all(not v for _,v in read(HERE/(key+'-scale-restore.json'))['properties']))
 for result in receipt['results']:
  check(key+result['name']+': captured',(HERE/(key+'-'+result['name']+'.png')).is_file())
  check(key+result['name']+': outer held',result['outer']==0)
  check(key+result['name']+': contained',not result['failures'])
  if 'keyboard' in result['name']:check(key+result['name']+': input visible',result['field']['bottom']<=result['viewport']['visible']+2 and result['viewport']['keyboardCover']>100)
close=HERE.parent/'unit-c-close';before=read(close/'before.json');after=read(HERE/'after.json')
liveCookies=read(HERE/'cookie-live.json')['rows']
check('live sign-in retained',any(c['name']=='connect.sid' and any(b['name']==c['name'] and b['hash']==c['hash'] for b in before['cookies']) for c in liveCookies))
check('live secure CSRF token present',any(c['name']=='XSRF-TOKEN' and c['secure'] and c['session'] for c in liveCookies))
check('account30',before['accountIds']==after['accountIds']==['30'])
check('12 drafts zero actions',len(after['rows'])==12 and all(r['type']=='draft' for r in after['rows']))
check('journal exact',before['journalHash']==after['journalHash'])
check('every retained row exact',before['rows']==after['rows'])
check('local storage exact',sorted(before['localStorage'],key=lambda r:r['key'])==sorted(after['localStorage'],key=lambda r:r['key']))
old={(r['host'],r['name']):r['hash'] for r in before['cookies']};new={(r['host'],r['name']):r['hash'] for r in after['cookies']}
changed=[name for name in old if old[name]!=new.get(name)]
check('session and push preserved',all(name[1].lower() in ['xsrf-token','csrf-token','csrf'] for name in changed))
check('ordinary pulled exact',sha(ROOT/'output/b6-unit-b-ordinary.apk')==sha(ROOT/'output/b6-unit-c-installed.apk')==APK)
with ZipFile(ROOT/'output/b6-unit-c-installed.apk') as archive:
 assets=[n for n in archive.namelist() if n.startswith('assets/public/') and not n.endswith('/')]
 check('fixture absent',all(b'__B6_DEVICE_FIXTURE__' not in archive.read(n) and b'b6-reader-fixture.local' not in archive.read(n) for n in assets))
 config=json.loads(archive.read('assets/capacitor.config.json'));check('ordinary hostname',config.get('server',{}).get('hostname','localhost')=='localhost')
 check('installed scripts present',all('assets/public/'+u.split('https://localhost/')[1] in assets for u in after['scripts'] if u.startswith('https://localhost/')))
 assetRows=[]
 for name in assets:
  relative=name.removeprefix('assets/public/');data=archive.read(name)
  native=ROOT/'rora-frontend/android/app/src/main/assets/public'/relative
  dist=ROOT/'rora-frontend/dist-mobile'/relative
  assetRows.append({'path':name,'sha256':hashlib.sha256(data).hexdigest(),'matchesNative':native.is_file() and native.read_bytes()==data,'matchesDist':dist.read_bytes()==data if dist.is_file() else None})
 check('all packaged assets match synced source',all(a['matchesNative'] for a in assetRows))
 check('all Vite assets match',all(a['matchesDist'] is not False for a in assetRows))
 check('only Capacitor generated files outside dist',[a['path'] for a in assetRows if a['matchesDist'] is None]==['assets/public/cordova.js','assets/public/cordova_plugins.js'])
readback=read(HERE/'ordinary-readback.json')
check('ordinary fixture and scale cleared',readback['origin']=='https://localhost' and not readback['fixture'] and readback['scale']==1 and not readback['textAdjust'])
for name in ['final-ordinary-build.txt','final-fixture-build.txt','ready-ordinary-build.txt','ready-fixture-build.txt','delivery-ordinary-build.txt','delivery-fixture-build.txt']:
 log=(close/name).read_text(encoding='utf-8-sig');check(name+': mandatory build', '9568/9568 passed' in log and '18/18 checks passed' in log and 'BUILD SUCCESSFUL' in log)
for name in ['ordinary','fixture']:
 check(name+': retained signer','2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556' in (HERE/('signer-'+name+'.txt')).read_text(encoding='utf-8-sig'))
final=read(HERE/'final-status.json');check('safe surface',not final['rora']['foreground'] and not final['screen']['keyboardShown'] and not final['forwards'] and not final['lock'])
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT,text=True,encoding='utf-8').strip()
delta=git('diff','--name-only',SOURCE,DELIVERY_SOURCE,'--','rora-frontend/src').splitlines()
check('broad Studio source carry is bounded',sorted(delta)==sorted(['rora-frontend/src/designStudio/Inspector.jsx','rora-frontend/src/designStudio/state/designStudioProvenance.js','rora-frontend/src/verse-reader-secondary-phone.css']))
styleDelta=git('diff','--unified=0',SOURCE,DELIVERY_SOURCE,'--','rora-frontend/src/verse-reader-secondary-phone.css')
check('broad Studio styles unchanged',all('rd-studio-page' not in line for line in styleDelta.splitlines() if line.startswith(('+','-')) and not line.startswith(('+++','---'))))
mainDelta=git('diff','--name-only','c82b5c19',DELIVERY_SOURCE,'--','rora-frontend/src/main')
check('Main source unchanged this turn',not mainDelta)
check('avatar initial is decorative', '<span className="rd-avatar-preview" aria-hidden="true">' in git('show',DELIVERY_SOURCE+':rora-frontend/src/blocks/features/reader/parts/ReaderParts.jsx'))
for path in ['rora-frontend/android','rora-frontend/ios']:
 check(path+': native unchanged',git('rev-parse',DELIVERY_SOURCE+':'+path)==git('rev-parse','c82b5c19:'+path))
for path in ['backend-logic','rora-admin-portal']:
 check(path+': server source exact',git('rev-parse',DELIVERY_SOURCE+':'+path)==git('rev-parse','b1ad95e7:'+path))
check('shared product equals server outside inherited client legal bindings',git('diff','--name-only','b1ad95e7',DELIVERY_SOURCE,'--','shared').splitlines()==['shared/legal/release.json'])
check('inherited legal bindings unchanged this turn',git('rev-parse',DELIVERY_SOURCE+':shared/legal/release.json')==git('rev-parse','c82b5c19:shared/legal/release.json'))
result={'source':DELIVERY_SOURCE,'matrixSource':SOURCE,'ordinarySha256':APK,'fixtureSha256':DELIVERY_FIXTURE,'matrixFixtureSha256':FIXTURE,'matrix':matrix,'assets':assetRows,'cookieChanges':changed,'trees':{p:git('rev-parse',DELIVERY_SOURCE+':'+p) for p in ['rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared','rora-admin-portal']},'checks':checks,'passed':sum(c['pass'] for c in checks),'total':len(checks),'failed':[c for c in checks if not c['pass']]}
(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:result[k] for k in ['passed','total','failed','cookieChanges']}))
raise SystemExit(bool(result['failed']))
